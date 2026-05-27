package bootstrap

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const TypescriptDemoProjectName = "zod (default sample)"

var typescriptDemoCodesetSpec = demoCodesetSpec{
	ProjectName: TypescriptDemoProjectName,
	Description: "github.com/colinhacks/zod v3.25.76 source archive - 默认 TypeScript 部署样例（schema / generics / type inference，TypeScript 46.7K LoC）",
	Language:    "typescript",
	SourceURL:   "https://github.com/colinhacks/zod.git",
	SourceRef:   "v3.25.76@463f03eb8183dcdcdf735b180f2bf40883e66220",
	ArchiveURL:  "https://github.com/colinhacks/zod/archive/refs/tags/v3.25.76.zip",
	LogName:     "typescript",
}

func EnsureTypescriptDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromRemoteArchive(ctx, db, store, cfg, typescriptDemoCodesetSpec)
}
