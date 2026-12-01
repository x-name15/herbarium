//go:build desktop || bindings

package main

import (
	"bytes"
	_ "embed"
	"encoding/binary"
	"fmt"

	"github.com/getlantern/systray"

	"github.com/x-name15/herbarium/internal/config"
)

//go:embed build/appicon.png
var trayIconPNG []byte

type trayLabels struct {
	tooltip   string
	openTitle string
	openTip   string
	statusTip string
	quitTitle string
	quitTip   string
}

func trayStrings(lang config.UILanguage, listenAddr string) trayLabels {
	if lang == config.LangSpanish {
		return trayLabels{
			tooltip:   fmt.Sprintf("Herbarium — MCP activo en http://%s/mcp", listenAddr),
			openTitle: "Abrir Herbarium",
			openTip:   "Mostrar la ventana de Herbarium",
			statusTip: "Endpoint local del servidor MCP",
			quitTitle: "Salir de Herbarium",
			quitTip:   "Detener el servidor MCP y cerrar Herbarium",
		}
	}
	return trayLabels{
		tooltip:   fmt.Sprintf("Herbarium — MCP active on http://%s/mcp", listenAddr),
		openTitle: "Open Herbarium",
		openTip:   "Show the Herbarium window",
		statusTip: "Local MCP server endpoint",
		quitTitle: "Quit Herbarium",
		quitTip:   "Stop the MCP server and exit Herbarium",
	}
}

// pngToICO wraps a PNG image inside a valid Windows Vista+ ICO container header.
func pngToICO(pngData []byte) []byte {
	var buf bytes.Buffer
	_ = binary.Write(&buf, binary.LittleEndian, uint16(0))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	buf.Write([]byte{0, 0, 0, 0})
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(32))
	_ = binary.Write(&buf, binary.LittleEndian, uint32(len(pngData)))
	_ = binary.Write(&buf, binary.LittleEndian, uint32(22))
	buf.Write(pngData)
	return buf.Bytes()
}

func (a *App) startTray() {
	systray.Run(func() {
		addr := a.ListenAddr()
		labels := trayStrings(a.UILanguage(), addr)

		systray.SetIcon(pngToICO(trayIconPNG))
		systray.SetTitle("Herbarium")
		systray.SetTooltip(labels.tooltip)

		mOpen := systray.AddMenuItem(labels.openTitle, labels.openTip)
		mStatus := systray.AddMenuItem(fmt.Sprintf("MCP: http://%s/mcp", addr), labels.statusTip)
		mStatus.Disable()
		systray.AddSeparator()
		mQuit := systray.AddMenuItem(labels.quitTitle, labels.quitTip)

		a.mu.Lock()
		a.trayOpen = mOpen
		a.trayStatus = mStatus
		a.trayQuit = mQuit
		a.mu.Unlock()

		go func() {
			for {
				select {
				case <-mOpen.ClickedCh:
					a.ShowWindow()
				case <-mQuit.ClickedCh:
					a.QuitApp()
					return
				}
			}
		}()
	}, func() {})
}

func (a *App) refreshTrayLabels() {
	a.mu.Lock()
	mOpen := a.trayOpen
	mStatus := a.trayStatus
	mQuit := a.trayQuit
	addr := a.appCfg.ListenAddr
	lang := config.LangEnglish
	if a.svc != nil {
		lang = a.svc.Settings().UILanguage
	}
	a.mu.Unlock()

	if mOpen == nil || mStatus == nil || mQuit == nil {
		return
	}
	if addr == "" {
		addr = config.DefaultAppConfig().ListenAddr
	}
	labels := trayStrings(lang, addr)
	systray.SetTooltip(labels.tooltip)
	mOpen.SetTitle(labels.openTitle)
	mOpen.SetTooltip(labels.openTip)
	mStatus.SetTitle(fmt.Sprintf("MCP: http://%s/mcp", addr))
	mStatus.SetTooltip(labels.statusTip)
	mQuit.SetTitle(labels.quitTitle)
	mQuit.SetTooltip(labels.quitTip)
}
