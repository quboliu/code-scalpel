package bootstrap

import (
	"fmt"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"gorm.io/gorm"
)

// CleanupLegacyGlobalMemoryOwner moves memories imported under the historical
// "global" pseudo owner to the platform account. It is idempotent: after the
// first run, no rows match the old deterministic owner UUID.
func CleanupLegacyGlobalMemoryOwner(db *gorm.DB) error {
	if db == nil {
		return fmt.Errorf("memory global owner cleanup database is not configured")
	}
	if !db.Migrator().HasTable("memories") {
		return nil
	}
	platformID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		return err
	}
	oldGlobalOwnerID := memorycore.OwnerIDFromLegacyString("global")
	if oldGlobalOwnerID == platformID {
		return nil
	}
	res := db.Table("memories").
		Where("owner_id = ?", oldGlobalOwnerID).
		Update("owner_id", platformID)
	if res.Error != nil {
		return fmt.Errorf("cleanup legacy global memory owner: %w", res.Error)
	}
	if res.RowsAffected > 0 {
		slog.Info("legacy global memory owner cleaned", "rows", res.RowsAffected, "platform_owner_id", platformID)
	}
	return nil
}
