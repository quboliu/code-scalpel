package migrate

import (
	"time"

	"gorm.io/gorm"
)

// ledgerTable 是记录已应用迁移的表名。
const ledgerTable = "schema_migrations"

// schemaMigration 是 ledger 表的一行。checksum 目前存 id 本身，预留给未来
// 「同 id 内容变更检测」（若某迁移的 Run 逻辑改动，可用 checksum 报警）。
type schemaMigration struct {
	ID        string    `gorm:"column:id;primaryKey"`
	AppliedAt time.Time `gorm:"column:applied_at;not null;default:now()"`
	Checksum  string    `gorm:"column:checksum"`
}

func (schemaMigration) TableName() string { return ledgerTable }

// ensureLedger 幂等创建 ledger 表。用裸 SQL 而非 AutoMigrate，因为 ledger 本身
// 是迁移系统的基础设施，不能依赖它要编排的 AutoMigrate。
func ensureLedger(db *gorm.DB) error {
	return db.Exec(`
		CREATE TABLE IF NOT EXISTS ` + ledgerTable + ` (
			id          TEXT PRIMARY KEY,
			applied_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
			checksum    TEXT
		)
	`).Error
}

// loadApplied 读出已应用迁移 id 集合。
func loadApplied(db *gorm.DB) (map[string]bool, error) {
	var ids []string
	if err := db.Table(ledgerTable).Pluck("id", &ids).Error; err != nil {
		return nil, err
	}
	applied := make(map[string]bool, len(ids))
	for _, id := range ids {
		applied[id] = true
	}
	return applied, nil
}

// recordApplied 在迁移事务内写入 ledger 行。applied_at 用 Go 侧时间戳（可移植、
// 不依赖 DB 时钟方言）。ON CONFLICT DO NOTHING 让重复写入（理论上不会发生，因为
// 已应用会被跳过）安全 no-op。
func recordApplied(tx *gorm.DB, id string) error {
	return tx.Exec(
		`INSERT INTO `+ledgerTable+` (id, applied_at, checksum) VALUES (?, ?, ?)
		 ON CONFLICT (id) DO NOTHING`,
		id, time.Now().UTC(), id,
	).Error
}
