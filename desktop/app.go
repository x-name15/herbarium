//go:build desktop || bindings

package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os/exec"
	"runtime"
	"sync"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/server"
	"github.com/x-name15/herbarium/internal/service"
)

// DesktopStatus describes the live desktop launcher and local HTTP/MCP server state.
type DesktopStatus struct {
	HasGarden      bool   `json:"has_garden"`
	GardenDir      string `json:"garden_dir"`
	APIBaseURL     string `json:"api_base_url"`
	MCPEndpoint    string `json:"mcp_endpoint"`
	MinimizeToTray bool   `json:"minimize_to_tray"`
	StartOnLogin   bool   `json:"start_on_login"`
}

// App bridges Wails desktop capabilities with Herbarium's local Go server and MCP endpoint.
type App struct {
	mu     sync.Mutex
	ctx    context.Context
	appCfg config.AppConfig
	svc    *service.Service
	srv    *server.Server
}

// NewApp loads the OS-level desktop launcher configuration.
func NewApp() *App {
	appCfg, err := config.LoadAppConfig()
	if err != nil {
		appCfg = config.DefaultAppConfig()
	}
	return &App{appCfg: appCfg}
}

// MinimizeToTray reports whether closing the window should keep the MCP server running in the tray.
func (a *App) MinimizeToTray() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.appCfg.MinimizeToTray
}

// Startup saves the Wails context and starts the local Herbarium server if a garden is already configured.
func (a *App) Startup(ctx context.Context) {
	a.mu.Lock()
	a.ctx = ctx
	gardenDir := a.appCfg.GardenDir
	a.mu.Unlock()

	if gardenDir != "" {
		_ = a.OpenGarden(gardenDir)
	}
}

// Shutdown cleanly stops the local HTTP/MCP server and closes SQLite handles.
func (a *App) Shutdown(ctx context.Context) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.stopLocked(ctx)
}

// GetStatus returns the active garden path and local API/MCP URLs for the frontend.
func (a *App) GetStatus() DesktopStatus {
	a.mu.Lock()
	defer a.mu.Unlock()
	baseURL := "http://" + a.appCfg.ListenAddr
	return DesktopStatus{
		HasGarden:      a.svc != nil && a.appCfg.GardenDir != "",
		GardenDir:      a.appCfg.GardenDir,
		APIBaseURL:     baseURL,
		MCPEndpoint:    baseURL + "/mcp",
		MinimizeToTray: a.appCfg.MinimizeToTray,
		StartOnLogin:   a.appCfg.StartOnLogin,
	}
}

// SelectGardenDirectory opens a native OS folder picker dialog and returns the selected path.
func (a *App) SelectGardenDirectory() (string, error) {
	if a.ctx == nil {
		return "", errors.New("desktop runtime not initialized")
	}
	return wailsRuntime.OpenDirectoryDialog(a.ctx, wailsRuntime.OpenDialogOptions{
		Title: "Select Herbarium Garden Folder",
	})
}

// OpenGarden initializes or opens a garden directory, restarts the local HTTP/MCP server, and persists app.json.
func (a *App) OpenGarden(gardenDir string) error {
	a.mu.Lock()
	defer a.mu.Unlock()

	cfg, err := config.Load(gardenDir)
	if err != nil {
		return err
	}
	if a.appCfg.ListenAddr != "" {
		cfg.ListenAddr = a.appCfg.ListenAddr
	}

	svc, err := service.Open(cfg)
	if err != nil {
		return err
	}

	a.stopLocked(context.Background())

	srv := server.New(cfg, svc, nil)
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			fmt.Printf("herbarium server stopped: %v\n", err)
		}
	}()

	a.svc = svc
	a.srv = srv
	a.appCfg.GardenDir = gardenDir
	a.appCfg.ListenAddr = cfg.ListenAddr
	return config.SaveAppConfig(a.appCfg)
}

// OpenGardenInFileManager opens the active garden folder in the OS file explorer.
func (a *App) OpenGardenInFileManager() error {
	a.mu.Lock()
	dir := a.appCfg.GardenDir
	a.mu.Unlock()
	if dir == "" {
		return errors.New("no active garden directory")
	}
	switch runtime.GOOS {
	case "windows":
		return exec.Command("explorer", dir).Start()
	case "darwin":
		return exec.Command("open", dir).Start()
	default:
		return exec.Command("xdg-open", dir).Start()
	}
}

func (a *App) stopLocked(ctx context.Context) {
	if a.srv != nil {
		_ = a.srv.Shutdown(ctx)
		a.srv = nil
	}
	if a.svc != nil {
		_ = a.svc.Close()
		a.svc = nil
	}
}
