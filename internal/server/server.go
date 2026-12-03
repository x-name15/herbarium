// Package server wires Herbarium's HTTP JSON API, MCP server, and embedded web UI into one localhost process.
package server

import (
	"context"
	"net"
	"net/http"

	"github.com/x-name15/herbarium/internal/api"
	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/mcp"
	"github.com/x-name15/herbarium/internal/service"
)

// Server combines the HTTP API, MCP endpoint, and optional embedded frontend into one http.Server.
type Server struct {
	httpServer *http.Server
	handler    http.Handler
}

// New constructs a Server wired to svc and optional static web handler.
func New(cfg config.Config, svc *service.Service, webHandler http.Handler) *Server {
	return NewWithToken(cfg, svc, webHandler, "")
}

// NewWithToken constructs a Server protected by local Host/Origin checks and an optional desktop session token.
func NewWithToken(cfg config.Config, svc *service.Service, webHandler http.Handler, apiToken string) *Server {
	mux := http.NewServeMux()
	apiHandler := api.NewHandlerWithToken(svc, apiToken)
	mcpHandler := api.WithLocalHostCheck(mcp.NewHTTPHandler(svc))

	mux.Handle("/api/", apiHandler)
	mux.Handle("/mcp", mcpHandler)
	mux.Handle("/mcp/", mcpHandler)
	if webHandler != nil {
		mux.Handle("/", webHandler)
	}

	return &Server{
		handler: mux,
		httpServer: &http.Server{
			Addr:         cfg.ListenAddr,
			Handler:      mux,
			ReadTimeout:  cfg.ReadTimeout,
			WriteTimeout: cfg.WriteTimeout,
			IdleTimeout:  cfg.IdleTimeout,
		},
	}
}

// Handler returns the root http.Handler (useful for httptest integration tests).
func (s *Server) Handler() http.Handler {
	return s.handler
}

// ListenAndServe starts serving HTTP traffic on the configured address.
func (s *Server) ListenAndServe() error {
	return s.httpServer.ListenAndServe()
}

// Serve accepts incoming connections on an already bound net.Listener.
func (s *Server) Serve(ln net.Listener) error {
	return s.httpServer.Serve(ln)
}

// Shutdown gracefully stops the HTTP server.
func (s *Server) Shutdown(ctx context.Context) error {
	return s.httpServer.Shutdown(ctx)
}
