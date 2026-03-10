package bootstrap

import (
	"errors"
	"log/slog"
	"strings"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// EnsureDemoUser creates or refreshes the configured bootstrap admin user.
func EnsureDemoUser(db *gorm.DB, cfg config.DemoUserConfig) error {
	if !cfg.Enabled {
		return nil
	}

	email := strings.TrimSpace(strings.ToLower(cfg.Email))
	password := strings.TrimSpace(cfg.Password)
	displayName := strings.TrimSpace(cfg.DisplayName)

	if email == "" || password == "" || displayName == "" {
		return errors.New("bootstrap admin user config is incomplete")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	var user models.User
	err = db.Where("email = ?", email).First(&user).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	if errors.Is(err, gorm.ErrRecordNotFound) {
		user = models.User{
			Email:        email,
			PasswordHash: string(hashedPassword),
			DisplayName:  displayName,
		}
		if err := db.Create(&user).Error; err != nil {
			return err
		}
		slog.Info("Bootstrap admin user created", "email", email)
		return nil
	}

	updates := map[string]any{
		"password_hash": string(hashedPassword),
		"display_name":  displayName,
	}
	if err := db.Model(&user).Updates(updates).Error; err != nil {
		return err
	}

	slog.Info("Bootstrap admin user refreshed", "email", email)
	return nil
}
