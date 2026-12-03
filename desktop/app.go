//go:build desktop || bindings

package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"sync"
	"time"

	"github.com/getlantern/systray"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/server"
	"github.com/x-name15/herbarium/internal/service"
)

// DesktopStatus describes the live desktop launcher and local HTTP/MCP server state.
type DesktopStatus struct {
	HasGarden      bool   `json:"has_garden"`
	Ready          bool   `json:"ready"`
	GardenDir      string `json:"garden_dir"`
	APIBaseURL     string `json:"api_base_url"`
	APIToken       string `json:"api_token,omitempty"`
	MCPEndpoint    string `json:"mcp_endpoint"`
	MinimizeToTray bool   `json:"minimize_to_tray"`
	StartOnLogin   bool   `json:"start_on_login"`
}

// App bridges Wails desktop capabilities with Herbarium's local Go server and MCP endpoint.
type App struct {
	mu         sync.Mutex
	ctx        context.Context
	appCfg     config.AppConfig
	apiToken   string
	svc        *service.Service
	srv        *server.Server
	quitting   bool
	trayOpen   *systray.MenuItem
	trayStatus *systray.MenuItem
	trayQuit   *systray.MenuItem
	splash     *splashHandle
}

// SetSplash attaches the native startup splash handle so DomReady can dismiss it.
func (a *App) SetSplash(s *splashHandle) {
	a.mu.Lock()
	a.splash = s
	a.mu.Unlock()
}

// DomReady dismisses the native startup splash screen once the Wails WebView UI is ready.
func (a *App) DomReady(_ context.Context) {
	a.mu.Lock()
	s := a.splash
	a.splash = nil
	a.mu.Unlock()
	if s != nil {
		s.Close()
	}
}

// NewApp loads the OS-level desktop launcher configuration and generates an ephemeral session token.
func NewApp() *App {
	appCfg, err := config.LoadAppConfig()
	if err != nil {
		appCfg = config.DefaultAppConfig()
	}
	buf := make([]byte, 32)
	_, _ = rand.Read(buf)
	return &App{
		appCfg:   appCfg,
		apiToken: hex.EncodeToString(buf),
	}
}

// ListenAddr returns the active localhost bind address.
func (a *App) ListenAddr() string {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.appCfg.ListenAddr == "" {
		return config.DefaultAppConfig().ListenAddr
	}
	return a.appCfg.ListenAddr
}

// UILanguage returns the active garden's configured interface language.
func (a *App) UILanguage() config.UILanguage {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.svc != nil {
		return a.svc.Settings().UILanguage
	}
	if a.appCfg.GardenDir != "" {
		if cfg, err := config.Load(a.appCfg.GardenDir); err == nil {
			return cfg.UILanguage
		}
	}
	return config.LangEnglish
}

// MinimizeToTray reports whether closing the window should keep the MCP server running in the tray.
func (a *App) MinimizeToTray() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.appCfg.MinimizeToTray
}

// Startup saves the Wails context and opens any previously configured garden asynchronously so the window appears immediately.
func (a *App) Startup(ctx context.Context) {
	a.mu.Lock()
	a.ctx = ctx
	gardenDir := a.appCfg.GardenDir
	a.mu.Unlock()

	if gardenDir != "" {
		go func(dir string) {
			_ = a.OpenGarden(dir)
		}(gardenDir)
	}
}

// BeforeClose hides the window to the system tray when minimize_to_tray is active unless explicitly quitting.
func (a *App) BeforeClose(ctx context.Context) bool {
	a.mu.Lock()
	quitting := a.quitting
	minimize := a.appCfg.MinimizeToTray
	a.mu.Unlock()

	if !quitting && minimize {
		wailsRuntime.WindowHide(ctx)
		return true
	}
	return false
}

// ShowWindow restores and focuses the Herbarium desktop window from the system tray.
func (a *App) ShowWindow() {
	a.mu.Lock()
	ctx := a.ctx
	a.mu.Unlock()
	if ctx != nil {
		wailsRuntime.WindowShow(ctx)
		wailsRuntime.WindowUnminimise(ctx)
	}
}

// QuitApp exits Herbarium completely, stopping the local MCP server, closing SQLite, and terminating the process cleanly.
func (a *App) QuitApp() {
	a.mu.Lock()
	a.quitting = true
	ctx := a.ctx
	splash := a.splash
	a.splash = nil
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	a.stopLocked(shutdownCtx)
	cancel()
	a.mu.Unlock()

	if splash != nil {
		splash.Close()
	}
	systray.Quit()
	if ctx != nil {
		wailsRuntime.Quit(ctx)
	}
	go func() {
		time.Sleep(500 * time.Millisecond)
		os.Exit(0)
	}()
}

// Shutdown cleanly stops the local HTTP/MCP server and closes SQLite handles.
func (a *App) Shutdown(ctx context.Context) {
	a.mu.Lock()
	a.quitting = true
	splash := a.splash
	a.splash = nil
	a.stopLocked(ctx)
	a.mu.Unlock()
	if splash != nil {
		splash.Close()
	}
	systray.Quit()
}

// GetStatus returns the active garden path and local API/MCP URLs for the frontend.
func (a *App) GetStatus() DesktopStatus {
	a.mu.Lock()
	defer a.mu.Unlock()
	baseURL := "http://" + a.appCfg.ListenAddr
	return DesktopStatus{
		HasGarden:      a.appCfg.GardenDir != "",
		Ready:          a.svc != nil && a.srv != nil,
		GardenDir:      a.appCfg.GardenDir,
		APIBaseURL:     baseURL,
		APIToken:       a.apiToken,
		MCPEndpoint:    baseURL + "/mcp",
		MinimizeToTray: a.appCfg.MinimizeToTray,
		StartOnLogin:   a.appCfg.StartOnLogin,
	}
}

// UpdateDesktopPrefs persists minimize_to_tray and start_on_login into OS app.json and refreshes tray labels.
func (a *App) UpdateDesktopPrefs(minimizeToTray, startOnLogin bool) error {
	a.mu.Lock()
	a.appCfg.MinimizeToTray = minimizeToTray
	a.appCfg.StartOnLogin = startOnLogin
	err := config.SaveAppConfig(a.appCfg)
	a.mu.Unlock()
	a.refreshTrayLabels()
	return err
}

// SelectGardenDirectory opens a native OS folder picker dialog and returns the selected path.
func (a *App) SelectGardenDirectory() (string, error) {
	a.mu.Lock()
	ctx := a.ctx
	a.mu.Unlock()
	if ctx == nil {
		return "", errors.New("desktop runtime not initialized")
	}
	return wailsRuntime.OpenDirectoryDialog(ctx, wailsRuntime.OpenDialogOptions{
		Title: "Select Herbarium Garden Folder",
	})
}

// OpenGarden initializes or opens a garden directory, binds the local HTTP/MCP listener synchronously, and persists app.json.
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

	ln, err := net.Listen("tcp", cfg.ListenAddr)
	if err != nil {
		_ = svc.Close()
		return fmt.Errorf("bind %s: %w", cfg.ListenAddr, err)
	}

	srv := server.NewWithToken(cfg, svc, nil, a.apiToken)
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			fmt.Printf("herbarium server stopped: %v\n", err)
		}
	}()

	a.svc = svc
	a.srv = srv
	a.appCfg.GardenDir = gardenDir
	a.appCfg.ListenAddr = cfg.ListenAddr
	a.appCfg.MinimizeToTray = cfg.Desktop.MinimizeToTray
	a.appCfg.StartOnLogin = cfg.Desktop.StartOnLogin
	err = config.SaveAppConfig(a.appCfg)
	if err == nil {
		go a.refreshTrayLabels()
	}
	return err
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
