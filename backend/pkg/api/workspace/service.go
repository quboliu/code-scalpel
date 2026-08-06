// Package workspace provides codeset diagram-set workspace bindings.
package workspace

import (
	"errors"
)

var (
	ErrBindingNotFound = errors.New("binding not found")
	ErrProjectNotFound = errors.New("project not found")
)

// Service backs the codeset workspace diagram-set binding API, decoupled
// from the concrete storage engine behind Repository.
type Service struct {
	repo Repository
}

// NewService constructs a workspace Service backed by the given Repository.
func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}
