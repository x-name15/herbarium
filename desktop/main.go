//go:build desktop || bindings

// Command herbarium-desktop runs Herbarium as a native Wails desktop application with embedded MCP server.
package main

import (
	"embed"
	"log"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	app := NewApp()
	splash := startSplash(app.UILanguage())
	app.SetSplash(splash)
	go app.startTray()

	webviewDataDir := ""
	if cfgDir, err := os.UserConfigDir(); err == nil {
		webviewDataDir = filepath.Join(cfgDir, "Herbarium", "webview2")
	}

	err := wails.Run(&options.App{
		Title:            "Herbarium",
		Width:            1360,
		Height:           880,
		MinWidth:         1024,
		MinHeight:        680,
		BackgroundColour: &options.RGBA{R: 17, G: 20, B: 18, A: 255},
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: "com.mrjacket.herbarium.desktop",
			OnSecondInstanceLaunch: func(_ options.SecondInstanceData) {
				app.ShowWindow()
			},
		},
		OnStartup:     app.Startup,
		OnDomReady:    app.DomReady,
		OnBeforeClose: app.BeforeClose,
		OnShutdown:    app.Shutdown,
		Bind: []any{
			app,
		},
		Windows: &windows.Options{
			WebviewIsTransparent: false,
			WindowIsTranslucent:  false,
			Theme:                windows.SystemDefault,
			WebviewUserDataPath:  webviewDataDir,
		},
	})
	if err != nil {
		log.Fatalf("herbarium desktop failed: %v", err)
	}
}
