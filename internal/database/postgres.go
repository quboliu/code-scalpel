// Package database provides PostgreSQL connection management.
package database

import (
	"fmt"
	"log"
	"log/slog"
	"os"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// newSQLLogger 构造 GORM 的 SQL 日志器（task 202607120521 / 评审 R7）。
//
// 修复前：无条件 `logger.Default.LogMode(logger.Info)`。GORM 的 Info 级别会把**每一条
// 带绑定参数值的 SQL** 打进 stdout。而 runtime_configs 表以**明文 jsonb** 存 LLM API
// key，写回时整条 SQL（含 key）就这样进了日志管道。一处日志泄露 = 全局 secret 失守；
// 同一管道里还沉淀着用户 PII。
//
// 修复有两层，缺一不可：
//
//  1. **级别降到 Warn**：不再逐条打印正常 SQL。
//
//  2. **ParameterizedQueries: true**：这一层才是关键。光降级别是不够的——Warn 级别在
//     **查询出错或慢查询**时**依然会打印整条 SQL，并且把参数值内插进去**。也就是说，
//     一次失败的 runtime_configs 写入照样会把 API key 吐进日志。我在部署后翻真实容器
//     日志时当场看到了这个现象（带参 SQL 仍在 Warn 级别输出），才发现只降级别是假修。
//
//     开了这个开关，GORM 打印的 SQL 只保留占位符（$1, $2…），**参数值永不渲染**。
//     排障需要的 SQL 结构还在，secret 与 PII 则从这条管道里彻底消失。
//
// CS_SQL_DEBUG=1 可临时恢复 Info + 参数内插（本地排障用）——把「泄露 secret」变成一个
// 必须主动打开的开关，而不是默认行为。
//
// 残留（如实记录，未夸大）：runtime_configs 的 secret 仍以**明文落库**。落库加密需要引入
// 密钥管理，属第二波工作。本次只堵死了「日志」这条泄露管道。
func newSQLLogger() logger.Interface {
	if os.Getenv("CS_SQL_DEBUG") == "1" {
		slog.Warn("CS_SQL_DEBUG=1：GORM 将打印带参数值的 SQL——日志中会出现 secret 与 PII，切勿在生产开启")
		return logger.Default.LogMode(logger.Info)
	}
	return logger.New(
		log.New(os.Stdout, "\r\n", log.LstdFlags),
		logger.Config{
			SlowThreshold: 200 * time.Millisecond,
			LogLevel:      logger.Warn,
			// 关键：参数值一律不内插进日志。
			ParameterizedQueries:      true,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		},
	)
}

// Connect establishes a connection to PostgreSQL database.
func Connect(cfg config.DatabaseConfig) (*gorm.DB, error) {
	dsn := cfg.DSN()

	gormConfig := &gorm.Config{
		Logger: newSQLLogger(),
	}

	db, err := gorm.Open(postgres.Open(dsn), gormConfig)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	// Get underlying sql.DB for connection pool configuration
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get underlying db: %w", err)
	}

	// Configure connection pool
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(100)
	sqlDB.SetConnMaxLifetime(time.Hour)

	slog.Info("Connected to PostgreSQL",
		"host", cfg.Host,
		"port", cfg.Port,
		"database", cfg.DBName,
	)

	return db, nil
}

// MustConnect connects to the database and panics on failure.
func MustConnect(cfg config.DatabaseConfig) *gorm.DB {
	db, err := Connect(cfg)
	if err != nil {
		panic(err)
	}
	return db
}
