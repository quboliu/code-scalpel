# 现状分析 — drawv3-smoke 缺 worker 服务

## 文档信息

- Task ID: `202605181133-drawv3-add-worker`
- 日期: 2026-05-18

## 现状概述

drawv3-smoke 是 Draw V3 任务的隔离 docker stack，文件
`deployments/docker-compose.drawv3-smoke.yml` 共 174 行，定义 5 个服务：

| 服务 | container_name | host 端口 | 状态 |
|---|---|---|---|
| postgres | drawv3-postgres | 5533 | Up healthy |
| minio | drawv3-minio | 9100/9101 | Up healthy |
| plantuml | drawv3-plantuml | - | Up |
| server | drawv3-server | 8280 | Up |
| frontend | drawv3-frontend | 3200 | Up |

主 `deployments/docker-compose.yml` 还定义了 worker / generation-worker / neo4j /
prometheus / grafana / d2-renderer 等其它服务；drawv3-smoke 这一组**全部跳过**。

## 关键代码路径

### 1. job 进入队列的路径

server 侧（已正常工作）:
- 用户在前端创建 codeset → 触发 `POST /api/v1/jobs`（或类似）
- handler → `pkg/queue/Queue.Enqueue` → INSERT 到 `jobs` 表，状态 `pending`

### 2. worker dequeue 的路径（**目前缺失**）

```text
cmd/worker/main.go
  ↓ analyzer.Get(lang)              # 选 go analyzer
  ↓ database.Connect(cfg.Database)  # 连 postgres
  ↓ neo4jclient.NewClient(cfg.Neo4j) # **连 neo4j**（line 84-89，错误 → os.Exit(1)）
  ↓ s3client.NewClient(cfg.MinIO)    # 连 minio
  ↓ queue.New(db)                    # 创建 task queue
  ↓ worker.New(...)                  # 创建 worker
  ↓ w.Run(ctx)                       # 主循环
      ↓ pkg/worker/worker.go:226 processNextJob
          ↓ w.queue.Dequeue(ctx, w.language)   # 关键：SELECT FOR UPDATE SKIP LOCKED
          ↓ w.executeJob(ctx, job)             # 调用 analyzer + graph 写 neo4j
```

### 3. Dequeue 实现位置

`pkg/queue/`（具体文件未细读，但通过 SQL 推断使用 `FOR UPDATE SKIP LOCKED` 模式）
被 `pkg/worker/worker.go:228` 调用，每 poll interval 轮询一次。

### 4. 配置加载

`internal/config/config.go`:
- `Neo4jConfig.URI envDefault:"bolt://localhost:7687"` （line 206） —
  **envDefault 不支持设为空字符串覆盖**，必须传一个合法 URI
- `SandboxConfig.Mode envDefault:"process"` （line 247） — drawv3-smoke 用 process 模式即可

### 5. Neo4j 强依赖问题

`cmd/worker/main.go` 行 83-90：

```go
// Connect to Neo4j
neo4j, err := neo4jclient.NewClient(cfg.Neo4j)
if err != nil {
    logger.Error("failed to connect to Neo4j", "error", err)
    os.Exit(1)
}
defer neo4j.Close(context.Background())
logger.Info("connected to Neo4j")
```

`pkg/graph/neo4j/client.go:NewClient` 用 `neo4j.NewDriverWithContext(uri, auth)` —
neo4j-go-driver v5 这个调用是 **lazy connection**：仅验证 URI 格式，不实际握手。
因此即使 URI 指向不存在的主机，`NewClient` 也会成功返回，worker 能继续启动。

后续 `EnsureIndexes(ctx)` 会真连，失败也只是 `Warn` 不退出（行 92-94）。

→ 结论：**给 worker 一个合法但不通的 NEO4J_URI 即可让 worker 服务起来并 dequeue 任务**。
实际执行 job 时如调用 neo4j 会失败，job 进入 failed/retry 状态 —— 不影响本任务
「worker dequeue」的症状级验证。

## 数据流 / 调用链

```text
[用户操作 frontend]
   ↓
[server: POST /api/v1/jobs] → INSERT jobs (status=pending)
   ↓
[postgres: jobs 表] ← 这里目前堵住
   ↓ (本来应该)
[worker: Dequeue(lang)] → 但 drawv3-smoke 没起 worker container
   ↓
[worker: executeJob] → analyzer + S3 + Neo4j 写图
```

## 当前观察证据（一手）

### 容器状态

```text
NAMES                STATUS                    IMAGE
drawv3-server        Up 5 minutes              code-scalpel-server:drawv3
drawv3-frontend      Up 23 minutes             code-scalpel:drawv3
drawv3-plantuml      Up 23 minutes             plantuml/plantuml-server:tomcat
drawv3-postgres      Up 23 minutes (healthy)   pgvector/pgvector:pg16
drawv3-minio         Up 23 minutes (healthy)   minio/minio:...
```

→ **没有 drawv3-worker**

### jobs 表

```text
                  id                  | language | status  | attempts | started_at | locked_at
--------------------------------------+----------+---------+----------+------------+----------
 1dbde0f3-9afa-438e-850c-bc5eee24a53a | go       | pending |        0 |            |
```

→ attempts=0、locked_at=null、started_at=null：**没有任何 worker 调用过 Dequeue**

## 已知问题

1. drawv3-smoke compose 缺 worker 服务（本次任务范围）
2. drawv3-smoke 没有 Neo4j —— worker 执行 job 时会失败（不在本次必修范围，
   写到「已知限制」）
3. go analyzer 可能需要 git / 网络访问目标仓库等 —— 同上

## 与本次需求相关的模块 / 文件

- `deployments/docker-compose.drawv3-smoke.yml`（本次改）
- `deployments/docker/Dockerfile.worker`（复用，不改）
- `cmd/worker/main.go`（不改，但理解 startup 流程）
- `pkg/worker/worker.go`（不改，但理解 dequeue 调用点）
- `internal/config/config.go`（不改，但理解 env 默认值）

## 上下游影响

- **上游**: server 仍正常 enqueue job（无影响）
- **下游**: worker 起来后会消费 jobs 表，可能写 Neo4j（写失败 = job failed，不阻塞）
- **横切**: 不动 frontend / chat / API
