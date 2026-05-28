package bootstrap

import (
	"context"
	"io"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	GinDemoProjectName = "prometheus (default sample)"

	ginDemoDescription = "github.com/prometheus/prometheus v3.11.3 source archive - default Go deployment sample (TSDB + Service Monitoring)"
	ginDemoLanguage    = "go"
)

// ginDemoObjectStore is the shared S3 store contract used by every demo seeder.
type ginDemoObjectStore interface {
	ObjectExists(ctx context.Context, objectKey string) (bool, error)
	StatObject(ctx context.Context, objectKey string) (*s3.ObjectInfo, error)
	Upload(ctx context.Context, objectKey string, reader io.Reader, size int64, contentType string) error
}

var ginDemoCodesetSpec = demoCodesetSpec{
	ProjectName: GinDemoProjectName,
	Description:  ginDemoDescription,
	Language:    ginDemoLanguage,
	ArchiveFile: "prometheus-3.11.3.zip",
	LogName:     "go",
}

// EnsureGinDemoCodeset seeds the default Go (prometheus) sample from example/.
func EnsureGinDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromLocalArchive(ctx, db, store, cfg, ginDemoCodesetSpec)
}
