// Package workspace provides codeset diagram-set workspace bindings.
package workspace

import (
	"errors"

	"gorm.io/gorm"
)

var (
	ErrBindingNotFound = errors.New("binding not found")
	ErrProjectNotFound = errors.New("project not found")
)

// Service backs the codeset workspace diagram-set binding API.
type Service struct {
	db *gorm.DB
}

// NewService constructs a workspace Service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}
