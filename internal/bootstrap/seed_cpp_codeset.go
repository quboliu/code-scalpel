package bootstrap

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const CppDemoProjectName = "leveldb (default sample)"

var cppDemoCodesetSpec = demoCodesetSpec{
	ProjectName: CppDemoProjectName,
	Description: "github.com/google/leveldb 1.23 source archive - 默认 C++ 部署样例（Google KV store，DB / table / cache / iterator，C++ 17.9K LoC）",
	Language:    "cpp",
	SourceURL:   "https://github.com/google/leveldb.git",
	SourceRef:   "1.23@99b3c03b3284f5886f9ef9a4ef703d57373e61be",
	ArchiveURL:  "https://github.com/google/leveldb/archive/refs/tags/1.23.zip",
	LogName:     "cpp",
}

func EnsureCppDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromRemoteArchive(ctx, db, store, cfg, cppDemoCodesetSpec)
}
