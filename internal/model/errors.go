// Package model defines pure domain types, validation helpers, and typed errors for Herbarium.
package model

import (
	"errors"
	"fmt"
)

// Sentinel errors mapped consistently by the HTTP API and MCP server layers.
var (
	ErrNotFound            = errors.New("not found")
	ErrDuplicateSlug       = errors.New("duplicate slug")
	ErrDuplicateAlias      = errors.New("duplicate alias")
	ErrMissingSources      = errors.New("missing sources")
	ErrInvalidRelationType = errors.New("invalid relation type")
	ErrProjectIsolation    = errors.New("project isolation violation")
	ErrInvalidInput        = errors.New("invalid input")
	ErrValidation          = errors.New("validation failed")
)

// DomainError attaches a stable machine-readable code and message to a sentinel error.
type DomainError struct {
	Code    string
	Message string
	Cause   error
}

// Error returns the formatted error description.
func (e *DomainError) Error() string {
	if e.Message != "" {
		return fmt.Sprintf("%s: %s", e.Code, e.Message)
	}
	if e.Cause != nil {
		return fmt.Sprintf("%s: %v", e.Code, e.Cause)
	}
	return e.Code
}

// Unwrap returns the underlying sentinel error for errors.Is matching.
func (e *DomainError) Unwrap() error {
	return e.Cause
}

// NewDomainError constructs a DomainError wrapping a sentinel error.
func NewDomainError(code string, cause error, message string) *DomainError {
	return &DomainError{
		Code:    code,
		Message: message,
		Cause:   cause,
	}
}
