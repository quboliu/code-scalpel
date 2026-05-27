package bootstrap

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const CDemoProjectName = "redis (default sample)"

var cDemoCodesetSpec = demoCodesetSpec{
	ProjectName: CDemoProjectName,
	Description: "github.com/redis/redis 7.4.9 source archive - 默认 C 部署样例（Redis server，事件循环 / 网络协议 / 数据结构，C 179K LoC）",
	Language:    "c",
	SourceURL:   "https://github.com/redis/redis.git",
	SourceRef:   "7.4.9@009837ec26475d53982241fe2c0ba3b8d68ee40d",
	ArchiveURL:  "https://github.com/redis/redis/archive/refs/tags/7.4.9.zip",
	LogName:     "c",
}

func EnsureCDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromRemoteArchive(ctx, db, store, cfg, cDemoCodesetSpec)
}
