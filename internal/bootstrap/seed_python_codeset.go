package bootstrap

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const PythonDemoProjectName = "fastapi (default sample)"

var pythonDemoCodesetSpec = demoCodesetSpec{
	ProjectName: PythonDemoProjectName,
	Description: "github.com/fastapi/fastapi 0.115.14 source archive - 默认 Python 部署样例（async web framework / type hints / Pydantic，Python 68K LoC）",
	Language:    "python",
	SourceURL:   "https://github.com/fastapi/fastapi.git",
	SourceRef:   "0.115.14@ebdeda2de6e17036e3048940b7a9e725ef6a95b7",
	ArchiveURL:  "https://github.com/fastapi/fastapi/archive/refs/tags/0.115.14.zip",
	LogName:     "python",
}

func EnsurePythonDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromRemoteArchive(ctx, db, store, cfg, pythonDemoCodesetSpec)
}
