package bootstrap

import (
	"log/slog"

	"gorm.io/gorm"
)

// PurgeProfileCardDocuments 清理「画像卡」误接入的脏文档：
// code-scalpel skill 为每个 codeset 自动生成 profile-card.md / profile-card.en.md
// （分析画像，非用户文章），早期懒接入逻辑把它们 promote 成了独立 Document。
// 此函数硬删这些脏行——精确限定「由 SpaceItem 接入（source_space_item_id 非空）
// 且标题为 profile-card 文件名」，不会误伤用户手建的同名文档（后者 source 为 NULL）。
//
// 幂等：首次清空后再跑匹配 0 行，无副作用。
// task 202606050500（封面统一 + profile-card 不入库）后端收口。
func PurgeProfileCardDocuments(db *gorm.DB) error {
	res := db.Exec(
		`DELETE FROM documents
		 WHERE source_space_item_id IS NOT NULL
		   AND title IN (?, ?)`,
		"profile-card.md", "profile-card.en.md",
	)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected > 0 {
		slog.Info("PurgeProfileCardDocuments: removed promoted profile-card documents", "rows", res.RowsAffected)
	}
	return nil
}
