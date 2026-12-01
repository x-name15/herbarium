// Command herbarium runs the local Herbarium knowledge garden server and management CLI.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"github.com/x-name15/herbarium/internal/agents"
	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/server"
	"github.com/x-name15/herbarium/internal/service"
	"github.com/x-name15/herbarium/internal/version"
)

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "herbarium: %v\n", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) == 0 {
		return usageError()
	}

	switch args[0] {
	case "serve":
		return runServe(args[1:])
	case "init":
		return runInit(args[1:])
	case "rebuild-index":
		return runRebuildIndex(args[1:])
	case "install-skill":
		return runInstallSkill(args[1:])
	case "version", "--version", "-v":
		fmt.Println(version.Info())
		return nil
	default:
		return usageError()
	}
}

func runServe(args []string) error {
	fs := flag.NewFlagSet("serve", flag.ContinueOnError)
	gardenDir := fs.String("garden", "", "Path to the Herbarium garden directory")
	addr := fs.String("addr", "", "Local address to bind (e.g. 127.0.0.1:4321)")
	if err := fs.Parse(args); err != nil {
		return err
	}

	cfg, err := config.Load(*gardenDir)
	if err != nil {
		return err
	}
	if *addr != "" {
		cfg.ListenAddr = *addr
	}

	svc, err := service.Open(cfg)
	if err != nil {
		return err
	}
	defer func() { _ = svc.Close() }()

	srv := server.New(cfg, svc, nil)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		fmt.Printf("Herbarium listening on http://%s (garden: %s)\n", cfg.ListenAddr, cfg.GardenDir)
		fmt.Printf("MCP endpoint: http://%s/mcp\n", cfg.ListenAddr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
			return
		}
		errCh <- nil
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	}
}

func runInit(args []string) error {
	fs := flag.NewFlagSet("init", flag.ContinueOnError)
	gardenDir := fs.String("garden", "", "Path to the Herbarium garden directory to initialize")
	if err := fs.Parse(args); err != nil {
		return err
	}

	cfg, err := config.Load(*gardenDir)
	if err != nil {
		return err
	}
	svc, err := service.Open(cfg)
	if err != nil {
		return err
	}
	defer func() { _ = svc.Close() }()

	fmt.Printf("Initialized Herbarium garden at %s\n", cfg.GardenDir)
	return nil
}

func runRebuildIndex(args []string) error {
	fs := flag.NewFlagSet("rebuild-index", flag.ContinueOnError)
	gardenDir := fs.String("garden", "", "Path to the Herbarium garden directory")
	if err := fs.Parse(args); err != nil {
		return err
	}

	cfg, err := config.Load(*gardenDir)
	if err != nil {
		return err
	}
	svc, err := service.Open(cfg)
	if err != nil {
		return err
	}
	defer func() { _ = svc.Close() }()

	count, err := svc.RebuildIndex()
	if err != nil {
		return err
	}
	fmt.Printf("Rebuilt index for %d pages in %s\n", count, cfg.GardenDir)
	return nil
}

func runInstallSkill(args []string) error {
	if len(args) == 0 {
		return errors.New("usage: herbarium install-skill <antigravity|claude|cursor|codex>")
	}
	installed, err := agents.InstallSkill(args[0])
	if err != nil {
		return err
	}
	fmt.Printf("Installed Herbarium skill for %s at %s\n", installed.Label, installed.Path)
	return nil
}

func usageError() error {
	return errors.New("usage: herbarium <serve|init|rebuild-index|install-skill|version> [flags]")
}
