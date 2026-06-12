package assetcore

import (
	"fmt"

	"gorm.io/gorm"
)

func init() {
	Register(Step{
		Order: 7,
		Name:  "07-published-version-constraints",
		Run:   stepPublishedVersionConstraints,
	})
}

type publishedVersionRef struct {
	Table          string
	VersionTable   string
	IndexName      string
	ConstraintName string
}

var publishedVersionRefs = []publishedVersionRef{
	{
		Table:          "diagram_sets",
		VersionTable:   "diagram_set_versions",
		IndexName:      "idx_diagram_sets_published_version",
		ConstraintName: "fk_diagram_sets_published_version",
	},
	{
		Table:          "document_templates",
		VersionTable:   "document_template_versions",
		IndexName:      "idx_document_templates_published_version",
		ConstraintName: "fk_document_templates_published_version",
	},
	{
		Table:          "diagram_templates",
		VersionTable:   "diagram_template_versions",
		IndexName:      "idx_diagram_templates_published_version",
		ConstraintName: "fk_diagram_templates_published_version",
	},
}

func stepPublishedVersionConstraints(tx *gorm.DB) error {
	return migratePublishedVersionConstraints(tx)
}

func migratePublishedVersionConstraints(tx *gorm.DB) error {
	dialect := tx.Dialector.Name()
	for _, ref := range publishedVersionRefs {
		if !tx.Migrator().HasColumn(ref.Table, "published_version_id") {
			return fmt.Errorf("assetcore: %s.published_version_id missing", ref.Table)
		}
		for _, stmt := range publishedVersionStatements(dialect, ref) {
			if err := tx.Exec(stmt).Error; err != nil {
				return fmt.Errorf("apply %s published_version_id constraint/index: %w", ref.Table, err)
			}
		}
	}
	return nil
}

func publishedVersionStatements(dialect string, ref publishedVersionRef) []string {
	stmts := []string{
		fmt.Sprintf("CREATE INDEX IF NOT EXISTS %s ON %s(published_version_id)", ref.IndexName, ref.Table),
	}
	if dialect != "postgres" {
		return stmts
	}
	stmts = append(stmts, fmt.Sprintf(`
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint
		WHERE conname = '%s'
	) THEN
		ALTER TABLE %s
			ADD CONSTRAINT %s
			FOREIGN KEY (published_version_id)
			REFERENCES %s(id)
			ON DELETE SET NULL;
	END IF;
END $$;
`, ref.ConstraintName, ref.Table, ref.ConstraintName, ref.VersionTable))
	return stmts
}
