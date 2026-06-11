package assetcore

import (
	"fmt"

	"gorm.io/gorm"
)

// ownerConvergenceTables 是本切片需要把 owner_id 收敛为 NOT NULL 的资产表。
// ADR 0019 第四章迁移步骤 2：owner_id IS NULL → 平台账户 id，随后加 NOT NULL 约束。
var ownerConvergenceTables = []string{
	"diagram_sets",
	"document_templates",
	"diagram_templates",
	"skills",
}

func init() {
	Register(Step{
		Order: 2,
		Name:  "02-owner-not-null-convergence",
		Run:   stepOwnerNotNullConvergence,
	})
}

// stepOwnerNotNullConvergence 对四张资产表：
//  1. 记录迁移前行数；
//  2. UPDATE owner_id = 平台账户 WHERE owner_id IS NULL（回填 builtin 属主）；
//  3. 断言行数不变（只改值不增删行）；
//  4. ALTER COLUMN owner_id SET NOT NULL（raw SQL）。
//
// 幂等：重跑时无 NULL 可填（UPDATE 影响 0 行），SET NOT NULL 对已是 NOT NULL 的列为
// no-op，断言依旧成立。
func stepOwnerNotNullConvergence(tx *gorm.DB) error {
	platformID, err := PlatformOwnerID(tx)
	if err != nil {
		return err
	}

	for _, table := range ownerConvergenceTables {
		before, err := CountRows(tx, table)
		if err != nil {
			return err
		}

		if err := tx.Table(table).
			Where("owner_id IS NULL").
			Update("owner_id", platformID).Error; err != nil {
			return fmt.Errorf("backfill owner_id on %q: %w", table, err)
		}

		if err := AssertRowCountUnchanged(tx, table, before); err != nil {
			return err
		}

		// 仍存在 NULL 则不应加约束（fail-closed，避免 ALTER 报错被掩盖）。
		var remaining int64
		if err := tx.Table(table).Where("owner_id IS NULL").Count(&remaining).Error; err != nil {
			return fmt.Errorf("recount null owner_id on %q: %w", table, err)
		}
		if remaining != 0 {
			return fmt.Errorf("assetcore: %q still has %d rows with NULL owner_id after backfill", table, remaining)
		}

		stmt := fmt.Sprintf("ALTER TABLE %s ALTER COLUMN owner_id SET NOT NULL", table)
		if err := tx.Exec(stmt).Error; err != nil {
			return fmt.Errorf("set NOT NULL on %q.owner_id: %w", table, err)
		}
	}
	return nil
}
