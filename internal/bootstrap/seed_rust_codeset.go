package bootstrap

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const (
	RustDemoProjectName = "tokio (default sample)"

	rustDemoDescription = "github.com/tokio-rs/tokio v1.41.0 source archive - 默认 Rust 部署样例（720+ Rust 文件，Rust 异步运行时事实标准）"
	rustDemoLanguage    = "rust"
)

var rustDemoCodesetSpec = demoCodesetSpec{
	ProjectName: RustDemoProjectName,
	Description:  rustDemoDescription,
	Language:    rustDemoLanguage,
	ArchiveFile: "tokio-1.41.0.zip",
	LogName:     "rust",
}

// EnsureRustDemoCodeset seeds the default Rust (tokio) sample from example/.
func EnsureRustDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromLocalArchive(ctx, db, store, cfg, rustDemoCodesetSpec)
}
