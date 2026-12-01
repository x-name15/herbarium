//go:build (desktop || bindings) && windows

package main

import (
	"runtime"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"github.com/x-name15/herbarium/internal/config"
)

const (
	wsPopup         = 0x80000000
	wsVisible       = 0x10000000
	wsExTopmost     = 0x00000008
	wsExToolWindow  = 0x00000080
	wmPaint         = 0x000F
	wmClose         = 0x0010
	wmDestroy       = 0x0002
	wmEraseBkgnd    = 0x0014
	smCxScreen      = 0
	smCyScreen      = 1
	transparentMode = 1
	dtCenter        = 0x00000001
	dtSingleLine    = 0x00000020
	dtVCenter       = 0x00000004
	fwNormal        = 400
	fwSemibold      = 600
	cleartypeQual   = 5
)

var (
	modUser32   = syscall.NewLazyDLL("user32.dll")
	modGdi32    = syscall.NewLazyDLL("gdi32.dll")
	modKernel32 = syscall.NewLazyDLL("kernel32.dll")

	procRegisterClassExW = modUser32.NewProc("RegisterClassExW")
	procCreateWindowExW  = modUser32.NewProc("CreateWindowExW")
	procDefWindowProcW   = modUser32.NewProc("DefWindowProcW")
	procGetMessageW      = modUser32.NewProc("GetMessageW")
	procTranslateMessage = modUser32.NewProc("TranslateMessage")
	procDispatchMessageW = modUser32.NewProc("DispatchMessageW")
	procPostQuitMessage  = modUser32.NewProc("PostQuitMessage")
	procPostMessageW     = modUser32.NewProc("PostMessageW")
	procDestroyWindow    = modUser32.NewProc("DestroyWindow")
	procBeginPaint       = modUser32.NewProc("BeginPaint")
	procEndPaint         = modUser32.NewProc("EndPaint")
	procFillRect         = modUser32.NewProc("FillRect")
	procFrameRect        = modUser32.NewProc("FrameRect")
	procDrawTextW        = modUser32.NewProc("DrawTextW")
	procGetSystemMetrics = modUser32.NewProc("GetSystemMetrics")
	procUpdateWindow     = modUser32.NewProc("UpdateWindow")

	procCreateSolidBrush = modGdi32.NewProc("CreateSolidBrush")
	procCreateFontW      = modGdi32.NewProc("CreateFontW")
	procSelectObject     = modGdi32.NewProc("SelectObject")
	procDeleteObject     = modGdi32.NewProc("DeleteObject")
	procSetBkMode        = modGdi32.NewProc("SetBkMode")
	procSetTextColor     = modGdi32.NewProc("SetTextColor")

	procGetModuleHandleW = modKernel32.NewProc("GetModuleHandleW")
)

type wndClassExW struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type winPoint struct {
	x, y int32
}

type winMsg struct {
	hwnd    uintptr
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	pt      winPoint
}

type winRect struct {
	left, top, right, bottom int32
}

type paintStruct struct {
	hdc         uintptr
	fErase      int32
	rcPaint     winRect
	fRestore    int32
	fIncUpdate  int32
	rgbReserved [32]byte
}

// splashHandle manages the lifetime of the native startup splash window.
type splashHandle struct {
	mu     sync.Mutex
	hwnd   uintptr
	closed bool
}

var splashSubtitleText = "Starting local garden & MCP server..."

func rgbColor(r, g, b byte) uintptr {
	return uintptr(uint32(r) | uint32(g)<<8 | uint32(b)<<16)
}

func startSplash(lang config.UILanguage) *splashHandle {
	if lang == config.LangSpanish {
		splashSubtitleText = "Iniciando jardín local y servidor MCP..."
	} else {
		splashSubtitleText = "Starting local garden & MCP server..."
	}

	h := &splashHandle{}
	go h.run()
	go func() {
		time.Sleep(15 * time.Second)
		h.Close()
	}()
	return h
}

// Close destroys the native splash window if it is still visible.
func (s *splashHandle) Close() {
	if s == nil {
		return
	}
	s.mu.Lock()
	s.closed = true
	hwnd := s.hwnd
	s.mu.Unlock()
	if hwnd != 0 {
		procPostMessageW.Call(hwnd, wmClose, 0, 0)
	}
}

func (s *splashHandle) run() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	hInst, _, _ := procGetModuleHandleW.Call(0)
	className, err := syscall.UTF16PtrFromString("HerbariumSplashWindow")
	if err != nil {
		return
	}
	titlePtr, err := syscall.UTF16PtrFromString("Herbarium")
	if err != nil {
		return
	}

	wc := wndClassExW{
		cbSize:        uint32(unsafe.Sizeof(wndClassExW{})),
		lpfnWndProc:   syscall.NewCallback(splashWndProc),
		hInstance:     hInst,
		lpszClassName: className,
	}
	procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))

	const width, height = 380, 140
	screenW, _, _ := procGetSystemMetrics.Call(smCxScreen)
	screenH, _, _ := procGetSystemMetrics.Call(smCyScreen)
	x := (int(screenW) - width) / 2
	y := (int(screenH) - height) / 2

	hwnd, _, _ := procCreateWindowExW.Call(
		wsExTopmost|wsExToolWindow,
		uintptr(unsafe.Pointer(className)),
		uintptr(unsafe.Pointer(titlePtr)),
		wsPopup|wsVisible,
		uintptr(x),
		uintptr(y),
		width,
		height,
		0,
		0,
		hInst,
		0,
	)
	if hwnd == 0 {
		return
	}

	s.mu.Lock()
	s.hwnd = hwnd
	alreadyClosed := s.closed
	s.mu.Unlock()

	if alreadyClosed {
		procPostMessageW.Call(hwnd, wmClose, 0, 0)
	} else {
		procUpdateWindow.Call(hwnd)
	}

	var msg winMsg
	for {
		ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		procTranslateMessage.Call(uintptr(unsafe.Pointer(&msg)))
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
	}
}

func splashWndProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmEraseBkgnd:
		return 1
	case wmPaint:
		var ps paintStruct
		hdc, _, _ := procBeginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))

		fullRect := winRect{0, 0, 380, 140}
		bgBrush, _, _ := procCreateSolidBrush.Call(rgbColor(17, 20, 18))
		procFillRect.Call(hdc, uintptr(unsafe.Pointer(&fullRect)), bgBrush)
		procDeleteObject.Call(bgBrush)

		accentRect := winRect{0, 0, 380, 3}
		accentBrush, _, _ := procCreateSolidBrush.Call(rgbColor(127, 168, 134))
		procFillRect.Call(hdc, uintptr(unsafe.Pointer(&accentRect)), accentBrush)
		procDeleteObject.Call(accentBrush)

		borderBrush, _, _ := procCreateSolidBrush.Call(rgbColor(54, 73, 58))
		procFrameRect.Call(hdc, uintptr(unsafe.Pointer(&fullRect)), borderBrush)
		procDeleteObject.Call(borderBrush)

		procSetBkMode.Call(hdc, transparentMode)
		fontFace, _ := syscall.UTF16PtrFromString("Segoe UI")

		titleFont, _, _ := procCreateFontW.Call(
			uintptr(uint32(0xFFFFFFE2)), // -30px
			0, 0, 0, fwSemibold, 0, 0, 0, 0, 0, 0, cleartypeQual, 0,
			uintptr(unsafe.Pointer(fontFace)),
		)
		oldFont, _, _ := procSelectObject.Call(hdc, titleFont)
		procSetTextColor.Call(hdc, rgbColor(242, 244, 240))
		titleUTF16, _ := syscall.UTF16FromString("Herbarium")
		titleRect := winRect{20, 34, 360, 74}
		procDrawTextW.Call(hdc, uintptr(unsafe.Pointer(&titleUTF16[0])), uintptr(len(titleUTF16)-1), uintptr(unsafe.Pointer(&titleRect)), dtCenter|dtSingleLine|dtVCenter)

		subFont, _, _ := procCreateFontW.Call(
			uintptr(uint32(0xFFFFFFF0)), // -16px
			0, 0, 0, fwNormal, 0, 0, 0, 0, 0, 0, cleartypeQual, 0,
			uintptr(unsafe.Pointer(fontFace)),
		)
		procSelectObject.Call(hdc, subFont)
		procSetTextColor.Call(hdc, rgbColor(155, 176, 160))
		subUTF16, _ := syscall.UTF16FromString(splashSubtitleText)
		subRect := winRect{20, 78, 360, 110}
		procDrawTextW.Call(hdc, uintptr(unsafe.Pointer(&subUTF16[0])), uintptr(len(subUTF16)-1), uintptr(unsafe.Pointer(&subRect)), dtCenter|dtSingleLine|dtVCenter)

		procSelectObject.Call(hdc, oldFont)
		procDeleteObject.Call(titleFont)
		procDeleteObject.Call(subFont)

		procEndPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
		return 0
	case wmClose:
		procDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		procPostQuitMessage.Call(0)
		return 0
	default:
		ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
		return ret
	}
}
