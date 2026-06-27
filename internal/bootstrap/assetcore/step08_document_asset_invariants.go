package assetcore

import (
	"fmt"

	"gorm.io/gorm"
)

func init() {
	Register(Step{
		Order: 8,
		Name:  "08-document-asset-invariants",
		Run:   stepDocumentAssetInvariants,
	})
}

func stepDocumentAssetInvariants(tx *gorm.DB) error {
	return migrateDocumentAssetInvariants(tx, true)
}

func migrateDocumentAssetInvariants(tx *gorm.DB, applyFinalDDL bool) error {
	beforeDocuments, err := CountRows(tx, "documents")
	if err != nil {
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
		return fmt.Errorf("repair documents.owner_id invariant: %w", err)
	}

	if err := tx.Exec(`
		UPDATE documents
		SET visibility = CASE
			WHEN published_revision_id IS NOT NULL THEN ?
			ELSE ?
		END
		WHERE visibility IS NULL
			OR visibility = ''
			OR visibility NOT IN (?, ?)
	`, documentVisibilityPublic, documentVisibilityPrivate, documentVisibilityPrivate, documentVisibilityPublic).Error; err != nil {
		return fmt.Errorf("repair documents.visibility invariant: %w", err)
	}

	if err := tx.Exec(`
		UPDATE documents
		SET visibility = ?
		WHERE visibility = ? AND published_revision_id IS NULL
	`, documentVisibilityPrivate, documentVisibilityPublic).Error; err != nil {
		return fmt.Errorf("repair public documents without published revision: %w", err)
	}

	if err := AssertRowCountUnchanged(tx, "documents", beforeDocuments); err != nil {
		return err
	}
	if err := assertDocumentAssetInvariants(tx); err != nil {
		return err
	}
	if !applyFinalDDL {
		return nil
	}
	for _, stmt := range documentAssetInvariantStatements(tx.Dialector.Name()) {
		if err := tx.Exec(stmt).Error; err != nil {
			return fmt.Errorf("apply document asset invariant constraint: %w", err)
		}
	}
	return nil
}

func assertDocumentAssetInvariants(tx *gorm.DB) error {
	var missingOwner int64
	if err := tx.Table("documents").
		Where("owner_id IS NULL OR owner_id = ?", zeroUUIDLiteral).
		Count(&missingOwner).Error; err != nil {
		return fmt.Errorf("count documents missing owner_id: %w", err)
	}
	if missingOwner != 0 {
		return fmt.Errorf("assetcore: documents still has %d rows with missing owner_id", missingOwner)
	}

	var invalidVisibility int64
	if err := tx.Table("documents").
		Where("visibility IS NULL OR visibility = '' OR visibility NOT IN (?, ?)",
			documentVisibilityPrivate, documentVisibilityPublic).
		Count(&invalidVisibility).Error; err != nil {
		return fmt.Errorf("count documents invalid visibility: %w", err)
	}
	if invalidVisibility != 0 {
		return fmt.Errorf("assetcore: documents still has %d rows with invalid visibility", invalidVisibility)
	}

	var publicWithoutSnapshot int64
	if err := tx.Table("documents").
		Where("visibility = ? AND published_revision_id IS NULL", documentVisibilityPublic).
		Count(&publicWithoutSnapshot).Error; err != nil {
		return fmt.Errorf("count public documents without published revision: %w", err)
	}
	if publicWithoutSnapshot != 0 {
		return fmt.Errorf("assetcore: documents still has %d public rows without published_revision_id", publicWithoutSnapshot)
	}
	return nil
}

func documentAssetInvariantStatements(dialect string) []string {
	if dialect != "postgres" {
		return nil
	}
	return []string{
		`ALTER TABLE documents ALTER COLUMN owner_id SET NOT NULL`,
		`ALTER TABLE documents ALTER COLUMN visibility SET NOT NULL`,
		fmt.Sprintf(`
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ck_documents_owner_id_nonzero'
	) THEN
		ALTER TABLE documents
			ADD CONSTRAINT ck_documents_owner_id_nonzero
			CHECK (owner_id <> '%s'::uuid);
	END IF;
END $$;
`, zeroUUIDLiteral),
		fmt.Sprintf(`
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ck_documents_visibility_values'
	) THEN
		ALTER TABLE documents
			ADD CONSTRAINT ck_documents_visibility_values
			CHECK (visibility IN ('%s', '%s'));
	END IF;
END $$;
`, documentVisibilityPrivate, documentVisibilityPublic),
		fmt.Sprintf(`
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'ck_documents_public_requires_revision'
	) THEN
		ALTER TABLE documents
			ADD CONSTRAINT ck_documents_public_requires_revision
			CHECK (visibility <> '%s' OR published_revision_id IS NOT NULL);
	END IF;
END $$;
`, documentVisibilityPublic),
	}
}
