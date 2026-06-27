package assetcore

import (
	"fmt"

	"gorm.io/gorm"
)

const (
	documentVisibilityPrivate = "private"
	documentVisibilityPublic  = "public"
	zeroUUIDLiteral           = "00000000-0000-0000-0000-000000000000"
)

func init() {
	Register(Step{
		Order: 3,
		Name:  "03-document-owner-visibility",
		Run:   stepDocumentOwnerVisibility,
	})
}

// stepDocumentOwnerVisibility implements ADR 0019 migration step 3:
// documents gets owner_id/visibility directly; document_collections drops
// visibility and becomes a pure organizing layer.
func stepDocumentOwnerVisibility(tx *gorm.DB) error {
	return migrateDocumentOwnerVisibility(tx, true)
}

func migrateDocumentOwnerVisibility(tx *gorm.DB, applyFinalDDL bool) error {
	beforeDocuments, err := CountRows(tx, "documents")
	if err != nil {
		return err
	}
	beforeCollections, err := CountRows(tx, "document_collections")
	if err != nil {
		return err
	}

	var beforePublicIDs []string
	if err := tx.Table("documents").
		Where("published_revision_id IS NOT NULL").
		Pluck("id", &beforePublicIDs).Error; err != nil {
		return fmt.Errorf("snapshot public documents before migration: %w", err)
	}

	if err := addColumnIfMissing(tx, "documents", "owner_id", "uuid"); err != nil {
		return err
	}
	if err := addColumnIfMissing(tx, "documents", "visibility", "varchar(16)"); err != nil {
		return err
	}

	if err := tx.Exec(`
		UPDATE documents
		SET owner_id = COALESCE(
			(SELECT dc.owner_id FROM document_collections dc WHERE dc.id = documents.collection_id),
			created_by
		)
		WHERE owner_id IS NULL OR owner_id = ?
	`, zeroUUIDLiteral).Error; err != nil {
		return fmt.Errorf("backfill documents.owner_id: %w", err)
	}

	if err := tx.Exec(`
		UPDATE documents
		SET visibility = CASE
			WHEN published_revision_id IS NOT NULL THEN ?
			ELSE ?
		END
	`, documentVisibilityPublic, documentVisibilityPrivate).Error; err != nil {
		return fmt.Errorf("backfill documents.visibility: %w", err)
	}

	if err := AssertRowCountUnchanged(tx, "documents", beforeDocuments); err != nil {
		return err
	}
	if err := AssertRowCountUnchanged(tx, "document_collections", beforeCollections); err != nil {
		return err
	}
	if err := AssertIDSetEqual(tx, "documents public set", beforePublicIDs,
		tx.Table("documents").Where("visibility = ?", documentVisibilityPublic)); err != nil {
		return err
	}

	var missingOwner int64
	if err := tx.Table("documents").Where("owner_id IS NULL OR owner_id = ?", zeroUUIDLiteral).Count(&missingOwner).Error; err != nil {
		return fmt.Errorf("count documents.owner_id nulls: %w", err)
	}
	if missingOwner != 0 {
		return fmt.Errorf("assetcore: documents still has %d rows with missing owner_id after backfill", missingOwner)
	}

	var missingVisibility int64
	if err := tx.Table("documents").Where("visibility IS NULL OR visibility = ''").Count(&missingVisibility).Error; err != nil {
		return fmt.Errorf("count documents.visibility blanks: %w", err)
	}
	if missingVisibility != 0 {
		return fmt.Errorf("assetcore: documents still has %d rows with blank visibility after backfill", missingVisibility)
	}

	if !applyFinalDDL {
		return nil
	}

	for _, column := range []string{"owner_id", "visibility"} {
		stmt := fmt.Sprintf("ALTER TABLE documents ALTER COLUMN %s SET NOT NULL", column)
		if err := tx.Exec(stmt).Error; err != nil {
			return fmt.Errorf("set NOT NULL on documents.%s: %w", column, err)
		}
	}
	if hasVisibility := tx.Migrator().HasColumn("document_collections", "visibility"); hasVisibility {
		if err := tx.Exec("ALTER TABLE document_collections DROP COLUMN IF EXISTS visibility").Error; err != nil {
			return fmt.Errorf("drop document_collections.visibility: %w", err)
		}
	}
	return AssertRowCountUnchanged(tx, "document_collections", beforeCollections)
}

func addColumnIfMissing(tx *gorm.DB, table, column, columnType string) error {
	if tx.Migrator().HasColumn(table, column) {
		return nil
	}
	stmt := fmt.Sprintf("ALTER TABLE %s ADD COLUMN %s %s", table, column, columnType)
	if err := tx.Exec(stmt).Error; err != nil {
		return fmt.Errorf("add column %s.%s: %w", table, column, err)
	}
	return nil
}
