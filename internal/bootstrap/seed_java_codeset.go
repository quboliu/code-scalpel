package bootstrap

import (
	"context"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

const (
	JavaDemoProjectName = "spring-core (default sample)"

	javaDemoDescription = "github.com/spring-projects/spring-framework v6.2.0 spring-core 子模块源码 - 默认 Java 部署样例（1000+ Java 文件，Spring IoC / Reflection 核心）"
	javaDemoLanguage    = "java"
)

var javaDemoCodesetSpec = demoCodesetSpec{
	ProjectName: JavaDemoProjectName,
	Description:  javaDemoDescription,
	Language:    javaDemoLanguage,
	ArchiveFile: "spring-core-6.2.0.zip",
	LogName:     "java",
}

// EnsureJavaDemoCodeset seeds the default Java (spring-core) sample from example/.
func EnsureJavaDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*DemoCodesetSeedResult, error) {
	return ensureDemoCodesetFromLocalArchive(ctx, db, store, cfg, javaDemoCodesetSpec)
}
