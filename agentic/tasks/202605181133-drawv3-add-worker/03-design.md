# 方案设计 — drawv3-smoke 加 go worker 服务

## 文档信息

- Task ID: `202605181133-drawv3-add-worker`
- 日期: 2026-05-18

## 候选方案对比

### 方案 A: 只加 worker 服务，给 NEO4J_URI 默认值（不实连）✅ **选定**

- 在 drawv3-smoke compose 加一个 `worker` 服务
- `NEO4J_URI=bolt://localhost:7687`（lazy 连接，启动不报错）
- `SANDBOX_MODE=process`、`LANGUAGE=go`
- depends_on: postgres healthy + minio healthy
- **优点**：最小改动；只多 1 个容器；保持 drawv3-smoke 轻量定位；
  本任务症状级验证（dequeue 发生、attempts>0）能通过
- **缺点**：执行 job 时写 neo4j 会失败 → job 进入 failed 状态；
  无法验证完整 analyzer → graph → embedding 流程

### 方案 B: 加 worker + 加 neo4j 服务

- 在 drawv3-smoke 也起 `neo4j:5-community`，让 worker 真能跑完整 pipeline
- **优点**：端到端 success 可能性高
- **缺点**：drawv3-smoke 从 5 → 7 容器（加 neo4j + 可能加 minio-init）；
  neo4j JVM 占内存大（~1GB）；启动慢（healthcheck start_period 30s）；
  超出本任务「让 worker 服务起来」的目标
- **取舍**：本任务非目标 #3 明确「不引入 Neo4j 到 drawv3-smoke
  （如果 worker 启动允许 lazy neo4j）」；选 A

### 方案 C: 改 cmd/worker/main.go 让 Neo4j 可选

- 类似 server 那样允许空 URI 跳过 Neo4j 初始化
- **优点**：从根上消除 drawv3-smoke 这种轻量场景的硬依赖
- **缺点**：动 cmd/worker/main.go 风险大；超出 P 级配置变更范围；
  与本任务「不改 cmd/worker/main.go」非目标冲突；属于另一项重构任务
- **结论**：留作后续工程改进，不在本任务

## 最终方案：A

在 `deployments/docker-compose.drawv3-smoke.yml` 末尾（frontend 之后、networks 之前）
新增 worker service block，并更新文件头部注释从「5 服务」改为「6 服务」。

## 变更点清单

### 1. 文件 `deployments/docker-compose.drawv3-smoke.yml`

#### 1.1 头部注释更新

- 行 11-13 `5 服务（postgres + server + frontend + plantuml + minio）` →
  `6 服务（postgres + minio + plantuml + server + frontend + worker）`
- 说明 worker 是 task 202605181133 加入
- 说明 worker 仅起 `LANGUAGE=go` 一个，Neo4j 走 lazy URI

#### 1.2 新增 worker 服务块

```yaml
  worker:
    build:
      context: ..
      dockerfile: deployments/docker/Dockerfile.worker
    image: code-scalpel-worker:drawv3
    container_name: drawv3-worker
    environment:
      - LANGUAGE=go
      - WORKER_METRICS_PORT=9091
      - WORKER_POOL_MIN_WORKERS=1
      - WORKER_POOL_MAX_WORKERS=2
      - WORKER_POOL_SCALE_INTERVAL=5s
      - GRAPH_WRITE_MAX_CONCURRENCY=1
      # DB / MinIO 复用 drawv3-smoke 已有服务
      - DB_HOST=postgres
      - DB_PORT=5432
      - DB_USER=postgres
      - DB_PASSWORD=postgres
      - DB_NAME=codescalpel
      - DB_SSLMODE=disable
      # Neo4j: drawv3-smoke 没起 neo4j 容器。
      # neo4j-go-driver v5 NewDriverWithContext 是 lazy 连接，启动时不实连接，
      # 因此可以给一个合法但不通的 URI 让 worker 启动成功 dequeue。
      # 实际 job 执行写 graph 时会失败 → job failed（本任务不要求 success）。
      - NEO4J_URI=bolt://localhost:7687
      - NEO4J_USERNAME=neo4j
      - NEO4J_PASSWORD=Admin123456!
      - NEO4J_DATABASE=neo4j
      - MINIO_ENDPOINT=minio:9000
      - MINIO_ACCESS_KEY=admin
      - MINIO_SECRET_KEY=Admin123456!
      - MINIO_BUCKET=codescalpel
      - MINIO_USE_SSL=false
      # Sandbox: process 模式（在 worker 容器内 fork/exec analyzer），
      # 不需要 container-in-container，避免 docker socket 挂载
      - SANDBOX_MODE=process
      - SANDBOX_TIMEOUT=5m
      - SANDBOX_CPU_LIMIT=300
      - SANDBOX_MEMORY_LIMIT=2147483648
    # 不挂 seccomp（drawv3-smoke 简化版；主 compose worker 才挂）
    # 不暴露 metrics 端口（drawv3-smoke 不起 Prometheus）
    depends_on:
      postgres:
        condition: service_healthy
      minio:
        condition: service_healthy
    networks:
      - drawv3-smoke
    restart: "no"
```

## 接口 / 数据结构 / 配置变更

- **接口变更**: 无
- **数据结构变更**: 无（jobs 表 schema 不动；只是触发 worker 写入已有列）
- **配置变更**:
  - 新增 1 个 docker compose service
  - 新增 1 个 docker image: `code-scalpel-worker:drawv3`

## 兼容性影响

- 主 docker-compose.yml（生产/全集 stack）不变 — 完全独立
- drawv3-smoke 其它 5 服务不变 — 它们的 service definition 一字不改
- 数据库连接：worker 共用 postgres `codescalpel` 库（不新建库）
- MinIO 共用 `codescalpel` bucket（不新建 bucket）

## 回滚方案

如果 worker 服务有问题需要立刻回退：

```bash
# 停 worker（不影响其它 5 服务）
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml stop worker
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml rm -f worker

# 如果需要 git 回滚
git revert <commit-sha>
```

回退到无 worker 状态后，jobs 表回到「pending 不被消费」的已知现状 —
不会破坏现有 5 服务的可用性。

## 验证方案

### 验证 1 — worker 容器启动

```bash
docker ps --format "table {{.Names}}\t{{.Status}}" | grep drawv3-worker
# Expected: drawv3-worker  Up <duration>
```

### 验证 2 — worker 日志

```bash
docker logs drawv3-worker 2>&1 | head -50
# Expected lines:
#   "starting analysis worker" "language":"go"
#   "connected to PostgreSQL"
#   "connected to Neo4j"  (lazy, 不实连)
#   "connected to MinIO"
#   "worker metrics server listening"
#   "queue listener 已启动"
```

### 验证 3 — jobs 表症状级（关键）

```bash
PGPASSWORD=postgres docker exec drawv3-postgres psql -U postgres -d codescalpel \
  -c "SELECT id, language, status, attempts, started_at IS NOT NULL AS started, \
      locked_at IS NOT NULL AS locked, \
      LEFT(COALESCE(error_message, ''), 80) AS err \
      FROM jobs ORDER BY created_at DESC LIMIT 5;"
```

Expected（任一即可）:
- status='success' / 'failed' / 'processing'
- attempts > 0 OR started=true OR locked=true

### 验证 4 — 回归 smoke

```bash
node scripts/draw-v3-ui-smoke.mjs    # Expected: 31/31
node scripts/draw-v3-saveas-smoke.mjs # Expected: 8/8
```

### 验证 5 — 其它 5 服务无副作用

```bash
docker ps --format "table {{.Names}}\t{{.Status}}" | grep drawv3
# Expected: 6 容器 Up（原 5 + 新 worker）
curl -s http://localhost:8280/health  # server 健康
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3200  # frontend 200
```
