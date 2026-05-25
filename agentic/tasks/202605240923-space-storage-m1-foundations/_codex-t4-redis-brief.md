# T4：Redis 缓存层接入（你是 codex，我是 claude 主导）

## 任务

从零接入 Redis 缓存层。**只新增文件**，不能修改任何现有 `pkg/api/space/` 或 `internal/models/` 的代码（那是 claude 主导 T3）。

## 范围（必做）

1. 新增 `pkg/cache/redis.go`：
   - 使用 `github.com/redis/go-redis/v9`
   - 导出 `Client` struct，封装 *redis.Client
   - 函数签名（最少）：
     ```go
     func NewClient(cfg config.RedisConfig) (*Client, error)
     func (c *Client) Close() error
     func (c *Client) Ping(ctx context.Context) error
     func (c *Client) Get(ctx context.Context, key string) (string, error)            // miss 返回 ""+nil
     func (c *Client) GetBytes(ctx context.Context, key string) ([]byte, error)       // miss 返回 nil+nil
     func (c *Client) SetEX(ctx context.Context, key string, val any, ttl time.Duration) error
     func (c *Client) Del(ctx context.Context, keys ...string) error
     func (c *Client) SAdd(ctx context.Context, key string, members ...string) error
     func (c *Client) SRem(ctx context.Context, key string, members ...string) error
     func (c *Client) SIsMember(ctx context.Context, key, member string) (bool, error)
     func (c *Client) Subscribe(ctx context.Context, channel string) <-chan string    // 包装 pubsub
     func (c *Client) Publish(ctx context.Context, channel, msg string) error
     ```
   - 必须实现 **TTL jitter**：内部包一层 `applyJitter(ttl)`，±10% 随机抖动
   - 必须 wire metrics（见 4）

2. 新增 `pkg/cache/singleflight.go`：
   - 用 `golang.org/x/sync/singleflight` 包一层
   - `func (c *Client) DoOnce(key string, fn func() (any, error)) (any, error)`
   - 用于防缓存击穿

3. 新增 `pkg/cache/noop.go`：
   - 实现 NoopClient（cfg.Endpoint 为空时返回此，避免空指针）
   - 全部方法返回 miss / nil

4. 新增 `pkg/metrics/cache.go`（或加进 metrics.go）：
   - `CacheHits prometheus.CounterVec` labels: `[layer]`（tree/content/url/presence）
   - `CacheMisses prometheus.CounterVec` labels: `[layer]`
   - `CacheErrors prometheus.CounterVec` labels: `[op]`（get/set/del/pub/sub）
   - `CacheSingleflightWait prometheus.Counter`

5. 在 `internal/config/config.go` 加：
   ```go
   type RedisConfig struct {
       Endpoint        string        `env:"REDIS_ENDPOINT" envDefault:""`            // 空 = 用 noop
       Password        string        `env:"REDIS_PASSWORD" envDefault:""`
       DB              int           `env:"REDIS_DB" envDefault:"0"`
       PoolSize        int           `env:"REDIS_POOL_SIZE" envDefault:"50"`
       MinIdleConns    int           `env:"REDIS_MIN_IDLE_CONNS" envDefault:"5"`
       DialTimeout     time.Duration `env:"REDIS_DIAL_TIMEOUT" envDefault:"3s"`
       ReadTimeout     time.Duration `env:"REDIS_READ_TIMEOUT" envDefault:"2s"`
       WriteTimeout    time.Duration `env:"REDIS_WRITE_TIMEOUT" envDefault:"2s"`
       TTLJitterPct    int           `env:"REDIS_TTL_JITTER_PCT" envDefault:"10"`    // ±10%
   }
   ```
   把 RedisConfig 挂到 Config struct 上。

6. `deployments/docker-compose.yml` 加 redis 单实例：
   ```yaml
   redis:
     image: redis:7-alpine
     container_name: codescalpel-redis
     command: redis-server --save 60 1 --loglevel warning --maxmemory 512mb --maxmemory-policy allkeys-lru
     ports:
       - "6379:6379"
     volumes:
       - ./.data/redis:/data
     healthcheck:
       test: ["CMD", "redis-cli", "ping"]
       interval: 5s
       timeout: 3s
       retries: 5
     restart: unless-stopped
     networks:
       - codescalpel
   ```
   （Sentinel 升级是 T10 做的，本任务只起单实例）

7. backend 服务的 `environment` / `depends_on` 加上 redis（看 docker-compose 里 backend 服务怎么写就照着加）

## 不要做的事

- ❌ 不要改 `pkg/api/space/`、`internal/models/`、`cmd/server/main.go`（claude 会接你的 client 然后调用）
- ❌ 不要写 space 业务相关的 cache key 逻辑（那是 T3/T4 接入时 claude 做）
- ❌ 不要做 Sentinel / Cluster（T10 才做）
- ❌ 不要做单测以外的功能测试

## 必做的事

- ✅ `go mod tidy` 把 `github.com/redis/go-redis/v9` 和 `golang.org/x/sync/singleflight`（如果还没有）加进 go.mod
- ✅ 写 `pkg/cache/redis_test.go`：起 `miniredis` 跑 Get/Set/Del/SAdd/SIsMember/jitter 边界（**注意：miniredis 是 testify 风格的依赖，可用 `github.com/alicebob/miniredis/v2`**）
- ✅ `go build ./...` 必须过
- ✅ `go test ./pkg/cache/... ./pkg/metrics/...` 必须过

## 沟通约定

- 文件按上述路径建好，不要起其他变体（claude 会按这些路径 import）
- 完工后**只回我一句**："T4 done"
- 任何阻塞先回我描述问题再停手

## 现状速览（不要怀疑）

- repo 根：本项目
- 已用 `slog`（不是 zap）
- 已用 `github.com/prometheus/client_golang`（在 pkg/metrics/metrics.go）
- 已用 `github.com/caarlos0/env/v10`（在 internal/config/config.go）
- 已有 `pkg/storage/s3/client.go` 是 MinIO wrapper，仿它的风格（NewClient + metrics 钩子 + Close）写 Redis Client

干吧。
