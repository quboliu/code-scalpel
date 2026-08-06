//go:build integration

// Package integration 的 canary 测试是测试体系的「地基哨兵」（03-design.md 切片 0）。
//
// 它的唯一职责：证明 CI / 本地隔离栈能真正起依赖、集成测试能真正连上并读写、
// 且在依赖缺失时 fail-closed 见红（而非 t.Skip 假绿）。
// 它不验证任何业务语义——业务级 contract 测试是后续切片。
//
// 运行：
//   scripts/test-stack.sh up
//   eval "$(scripts/test-stack.sh env)"
//   go test -tags=integration -run Canary ./tests/integration/...
//   scripts/test-stack.sh down
package integration

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/tests/testutil"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"
	redis "github.com/redis/go-redis/v9"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// TestCanary_TestStack 验证四个核心依赖（PG / Neo4j / Redis / MinIO）真实可达且可读写。
// 所有依赖故障一律 t.Fatal（fail-closed），不允许 t.Skip。
func TestCanary_TestStack(t *testing.T) {
	// 护栏：未指向一次性测试栈则直接拒跑（绝不误连主栈）。
	testutil.RequireTestStack(t)

	t.Run("postgres_roundtrip", canaryPostgres)
	t.Run("neo4j_roundtrip", canaryNeo4j)
	t.Run("redis_roundtrip", canaryRedis)
	t.Run("minio_health", canaryMinIO)
}

func canaryPostgres(t *testing.T) {
	dbCfg := config.DatabaseConfig{
		Host:     testutil.Env("TEST_DB_HOST", "localhost"),
		Port:     testutil.EnvInt("TEST_DB_PORT", 15432),
		User:     testutil.Env("TEST_DB_USER", "postgres"),
		Password: testutil.Env("TEST_DB_PASSWORD", "postgres"),
		DBName:   testutil.Env("TEST_DB_NAME", "codescalpel"),
		SSLMode:  testutil.Env("TEST_DB_SSLMODE", "disable"),
	}
	db, err := gorm.Open(postgres.Open(dbCfg.DSN()), &gorm.Config{})
	if err != nil {
		t.Fatalf("postgres connect failed (fail-closed): %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("postgres handle failed: %v", err)
	}
	defer sqlDB.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		t.Fatalf("postgres ping failed (fail-closed): %v", err)
	}

	// 真实读写往返：建临时表 → 插入 → 查询 → 自动随会话清理。
	const table = "_canary_probe"
	if err := db.Exec(`CREATE TEMP TABLE ` + table + ` (id int primary key, note text)`).Error; err != nil {
		t.Fatalf("create temp table: %v", err)
	}
	if err := db.Exec(`INSERT INTO `+table+` (id, note) VALUES (?, ?)`, 1, "ok").Error; err != nil {
		t.Fatalf("insert: %v", err)
	}
	var note string
	if err := db.Raw(`SELECT note FROM ` + table + ` WHERE id = 1`).Scan(&note).Error; err != nil {
		t.Fatalf("select: %v", err)
	}
	if note != "ok" {
		t.Fatalf("postgres roundtrip mismatch: got %q want %q", note, "ok")
	}
}

func canaryNeo4j(t *testing.T) {
	cfg := config.Neo4jConfig{
		URI:      testutil.Env("TEST_NEO4J_URI", "bolt://localhost:17687"),
		Username: testutil.Env("TEST_NEO4J_USERNAME", "neo4j"),
		Password: testutil.Env("TEST_NEO4J_PASSWORD", "Admin123456!"),
		Database: testutil.Env("TEST_NEO4J_DATABASE", "neo4j"),
	}
	client, err := neo4jclient.NewClient(cfg)
	if err != nil {
		t.Fatalf("neo4j connect failed (fail-closed): %v", err)
	}
	defer client.Close(context.Background())

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := client.Ping(ctx); err != nil {
		t.Fatalf("neo4j ping failed (fail-closed): %v", err)
	}

	id := fmt.Sprintf("canary-%d", time.Now().UnixNano())

	// 写一个唯一探针节点。
	if _, err := client.ExecuteWrite(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		_, err := tx.Run(ctx, `CREATE (n:CanaryProbe {id: $id})`, map[string]any{"id": id})
		return nil, err
	}); err != nil {
		t.Fatalf("neo4j write: %v", err)
	}
	// 清理：无论后续断言如何都删除探针节点。
	defer func() {
		_, _ = client.ExecuteWrite(context.Background(), func(tx neo4jdriver.ManagedTransaction) (any, error) {
			_, err := tx.Run(context.Background(), `MATCH (n:CanaryProbe {id: $id}) DELETE n`, map[string]any{"id": id})
			return nil, err
		})
	}()

	// 读回断言。
	got, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cur, err := tx.Run(ctx, `MATCH (n:CanaryProbe {id: $id}) RETURN count(n) AS c`, map[string]any{"id": id})
		if err != nil {
			return nil, err
		}
		rec, err := cur.Single(ctx)
		if err != nil {
			return nil, err
		}
		raw, _ := rec.Get("c")
		return raw, nil
	})
	if err != nil {
		t.Fatalf("neo4j read: %v", err)
	}
	if n, ok := got.(int64); !ok || n != 1 {
		t.Fatalf("neo4j roundtrip mismatch: got %v want count=1", got)
	}
}

func canaryRedis(t *testing.T) {
	addr := testutil.Env("TEST_REDIS_ADDR", "localhost:16379")
	rdb := redis.NewClient(&redis.Options{Addr: addr})
	defer rdb.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := rdb.Ping(ctx).Err(); err != nil {
		t.Fatalf("redis ping failed (fail-closed): %v", err)
	}

	key := fmt.Sprintf("_canary:%d", time.Now().UnixNano())
	defer rdb.Del(context.Background(), key)
	if err := rdb.Set(ctx, key, "ok", time.Minute).Err(); err != nil {
		t.Fatalf("redis set: %v", err)
	}
	val, err := rdb.Get(ctx, key).Result()
	if err != nil {
		t.Fatalf("redis get: %v", err)
	}
	if val != "ok" {
		t.Fatalf("redis roundtrip mismatch: got %q want %q", val, "ok")
	}
}

func canaryMinIO(t *testing.T) {
	endpoint := testutil.Env("TEST_MINIO_ENDPOINT", "http://localhost:19000")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint+"/minio/health/live", nil)
	if err != nil {
		t.Fatalf("minio request build: %v", err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("minio health failed (fail-closed): %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("minio health status: got %d want 200", resp.StatusCode)
	}
}
