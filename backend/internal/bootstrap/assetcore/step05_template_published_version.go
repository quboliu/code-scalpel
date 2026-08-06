package assetcore

import (
	"fmt"
	"log"

	"gorm.io/gorm"
)

const (
	templateVisibilityPrivate = "private"
	templateVisibilityPublic  = "public"
)

func init() {
	Register(Step{
		Order: 5,
		Name:  "05-template-published-version",
		Run:   stepTemplatePublishedVersion,
	})
}

// stepTemplatePublishedVersion implements ADR 0019 migration step 5:
// （diagram_templates/document_templates 已分别随 202607160307/202607160953 收编删除，表清单清空后本 step 为 no-op，保留以稳住 ledger 序列。）
func stepTemplatePublishedVersion(tx *gorm.DB) error {
	return migrateTemplatePublishedVersion(tx, true)
}

func migrateTemplatePublishedVersion(tx *gorm.DB, applyFinalDDL bool) error {
	for _, table := range []string{} {
		if err := migrateTemplatePublishedVersionTable(tx, table, applyFinalDDL); err != nil {
			return err
		}
	}
	return nil
}

func migrateTemplatePublishedVersionTable(tx *gorm.DB, table string, applyFinalDDL bool) error {
	// 列已存在不代表已迁移：AutoMigrate 先于 assetcore 跑、会按模型预建
	// published_version_id 列（live 首次部署实际踩中）。回填本身幂等
	// （仅填 public 且指针为 NULL 的行），防重由 registry 记录表负责，
	// 故无条件执行，绝不以 HasColumn 当作"已收敛"信号早退。
	beforeRows, err := CountRows(tx, table)
	if err != nil {
		return err
	}

	var beforePublicWithDefaultIDs []string
	if err := tx.Table(table).
		Where("visibility = ? AND default_version_id IS NOT NULL", templateVisibilityPublic).
		Pluck("id", &beforePublicWithDefaultIDs).Error; err != nil {
		return fmt.Errorf("snapshot %s public templates before migration: %w", table, err)
	}

	var publicWithoutDefaultCount int64
	if err := tx.Table(table).
		Where("visibility = ? AND default_version_id IS NULL", templateVisibilityPublic).
		Count(&publicWithoutDefaultCount).Error; err != nil {
		return fmt.Errorf("count %s public templates without default version: %w", table, err)
	}

	if err := addColumnIfMissing(tx, table, "published_version_id", "uuid"); err != nil {
		return err
	}

	if err := tx.Exec(fmt.Sprintf(`
		UPDATE %s
		SET published_version_id = default_version_id
		WHERE visibility = ?
			AND default_version_id IS NOT NULL
			AND published_version_id IS NULL
	`, table), templateVisibilityPublic).Error; err != nil {
		return fmt.Errorf("backfill %s.published_version_id: %w", table, err)
	}

	if err := tx.Exec(fmt.Sprintf(`
		UPDATE %s
		SET visibility = ?
		WHERE visibility = ?
			AND default_version_id IS NULL
	`, table), templateVisibilityPrivate, templateVisibilityPublic).Error; err != nil {
		return fmt.Errorf("tighten %s public templates without default version: %w", table, err)
	}

	if err := AssertRowCountUnchanged(tx, table, beforeRows); err != nil {
		return err
	}
	if err := AssertIDSetEqual(tx, table+" published pointer set", beforePublicWithDefaultIDs,
		tx.Table(table).Where("published_version_id IS NOT NULL")); err != nil {
		return err
	}
	if err := assertTemplatePublishedVersionConverged(tx, table); err != nil {
		return err
	}

	if !applyFinalDDL {
		return nil
	}

	if err := tx.Exec(fmt.Sprintf("ALTER TABLE %s ALTER COLUMN visibility SET NOT NULL", table)).Error; err != nil {
		return fmt.Errorf("set NOT NULL on %s.visibility: %w", table, err)
	}
	if publicWithoutDefaultCount > 0 {
		log.Printf("assetcore: %s had %d public rows without default_version_id; rows were tightened to private",
			table, publicWithoutDefaultCount)
	}
	return AssertRowCountUnchanged(tx, table, beforeRows)
}

func assertTemplatePublishedVersionConverged(tx *gorm.DB, table string) error {
	if !tx.Migrator().HasColumn(table, "published_version_id") {
		return fmt.Errorf("assetcore: %s.published_version_id missing", table)
	}

	var brokenPublic int64
	if err := tx.Table(table).
		Where("visibility = ? AND published_version_id IS NULL", templateVisibilityPublic).
		Count(&brokenPublic).Error; err != nil {
		return fmt.Errorf("count %s public templates without published version: %w", table, err)
	}
	if brokenPublic != 0 {
		return fmt.Errorf("assetcore: %s still has %d public rows without published_version_id", table, brokenPublic)
	}
	return nil
}
