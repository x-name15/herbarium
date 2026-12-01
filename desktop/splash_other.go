//go:build (desktop || bindings) && !windows

package main

import "github.com/x-name15/herbarium/internal/config"

// splashHandle is a no-op placeholder on non-Windows platforms.
type splashHandle struct{}

func startSplash(_ config.UILanguage) *splashHandle {
	return &splashHandle{}
}

// Close is a no-op on non-Windows platforms.
func (*splashHandle) Close() {}
