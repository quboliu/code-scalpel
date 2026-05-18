# 部署与验证 — drawv3-smoke 加 worker 服务

## 文档信息

- Task ID: `202605181133-drawv3-add-worker`
- 日期: 2026-05-18

## 构建 / 编译检查

### compose yaml 合法性

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml config --quiet
# Exit 0 → VALID
```

### worker 镜像 build

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build worker
```

结果（缓存命中，约 14 秒）：

```text
#12 [builder 7/7] RUN ... go build -o /app/worker ./cmd/worker/main.go
#12 DONE 4.7s
#17 naming to docker.io/library/code-scalpel-worker:drawv3 done
 Image code-scalpel-worker:drawv3 Built
```

## 部署步骤

### 1. 启 neo4j

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d neo4j
```

`drawv3-neo4j` 启动后约 15 秒 healthy（healthcheck start_period 30s 留足保护期）。

### 2. 启 worker

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d worker
```

depends_on 等 postgres / neo4j / minio 都 healthy 后启动。

### 3. 容器状态

修复后 6 → 7 容器 Up（包括新增 neo4j + worker；server / frontend / plantuml / postgres / minio 不动）：

```text
NAMES                STATUS
drawv3-worker        Up
drawv3-neo4j         Up (healthy)
drawv3-server        Up
drawv3-frontend      Up
drawv3-plantuml      Up
drawv3-postgres      Up (healthy)
drawv3-minio         Up (healthy)
```

## 单元测试

本次仅改 compose 配置 + 加 1 个 docker service；不改 Go 代码，不新增逻辑 → 无需新增/修改单测。
现有项目的单元测试不受影响。

## 集成测试 / 症状级验证

### 验证 1 — worker 启动日志（症状级）

```bash
docker logs drawv3-worker 2>&1 | head -15
```

关键 startup lines（节选）：

```json
{"msg":"starting analysis worker","language":"go"}
{"msg":"Connected to PostgreSQL","host":"postgres","port":5432,"database":"codescalpel"}
{"msg":"connected to PostgreSQL"}
{"msg":"connected to Neo4j"}
{"msg":"connected to MinIO","bucket":"codescalpel"}
{"msg":"worker metrics server listening","addr":":9091"}
{"msg":"queue listener 已启动","channel":"job_ready_go"}
{"msg":"sandbox initialized","mode":"process"}
{"msg":"worker starting","language":"go","pool_min_workers":1,"pool_max_workers":2}
{"msg":"worker pool scaled up","language":"go","worker_id":1,"pool_size":1}
```

→ worker 完成 6 项 startup 步骤，dequeue 主循环已启动。

### 验证 2 — Dequeue 真实发生（症状级核心证据）

worker 启动后约 2 秒内 SELECT `pending go jobs` 拿到 1 行，立即 UPDATE：

```text
SELECT * FROM jobs
WHERE status = 'pending' AND language = 'go' AND attempts < 3
ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED
... [rows:1]

UPDATE "jobs" SET "attempts"=attempts + 1,
    "locked_at"='2026-05-18 15:38:42.308',
    "started_at"='2026-05-18 15:38:42.308',
    "status"='processing',
    "updated_at"='2026-05-18 15:38:42.308'
WHERE "id" = '1dbde0f3-9afa-438e-850c-bc5eee24a53a'

{"msg":"processing job","job_id":"1dbde0f3-9afa-438e-850c-bc5eee24a53a",
 "project_id":"ddfeeefb-7106-45d5-afa2-705290397005","attempt":1}
```

随后 progress 从 10 升到 30（worker.executeJob 在跑 analyzer）。

### 验证 3 — jobs 表对比（修复前 vs 修复后）

修复前：

```text
                  id                  | language | status  | attempts | started_at | locked_at
--------------------------------------+----------+---------+----------+------------+----------
 1dbde0f3-9afa-438e-850c-bc5eee24a53a | go       | pending |        0 |            |
```

修复后（第一次 dequeue 期间）：

```text
                  id                  |   status   | attempts | progress | started | locked
--------------------------------------+------------+----------+----------+---------+--------
 1dbde0f3-9afa-438e-850c-bc5eee24a53a | processing |        1 |       30 | t       | t
```

→ status `pending` → `processing`，attempts `0` → `1`，started/locked 从 null → timestamp。
**任务核心症状级验收 #3 + #4 已满足**。

### 验证 4 — 回归 smoke（症状级）

```bash
node scripts/draw-v3-ui-smoke.mjs
# --- Summary: 31 pass · 0 fail · 31 total ---
```

```bash
node scripts/draw-v3-saveas-smoke.mjs
# --- Summary: 8 pass · 0 fail · 8 total ---
```

→ 31/31 + 8/8 全通过，新增 worker 服务对其它 5 服务零副作用。

### 验证 5 — 其它 5 服务无副作用

```bash
docker ps --format "{{.Names}}: {{.Status}}" | grep drawv3
# drawv3-worker / drawv3-neo4j / drawv3-frontend / drawv3-plantuml /
# drawv3-postgres / drawv3-minio / drawv3-server 全 Up
```

server / frontend uptime 不变；两个 smoke 通过证明前端交互链路也没破。

## 实际验证结果记录

| 验收项 | 结果 | 备注 |
|---|---|---|
| `drawv3-worker` 容器 Up | ✅ | 6 → 7 容器 |
| worker 日志显示 `connected to PostgreSQL` | ✅ | startup 行第 2 行 |
| worker 日志显示 `starting analysis worker` | ✅ | startup 行第 1 行 |
| worker 日志显示 `sandbox initialized` `worker starting` | ✅ | 主循环已开 |
| jobs 表 gin job `attempts > 0` | ✅ | 0 → 1 |
| jobs 表 gin job `locked_at != null` | ✅ | null → timestamp |
| jobs 表 gin job `started_at != null` | ✅ | null → timestamp |
| jobs 表 gin job status 离开 pending | ✅ | pending → processing |
| `draw-v3-ui-smoke.mjs` 31/31 | ✅ | 无回归 |
| `draw-v3-saveas-smoke.mjs` 8/8 | ✅ | 无回归 |
| 其它 5 服务 status 不变 | ✅ | docker ps 对比 |

## 已知限制

### 1. go analyzer 在 parse gin 时 OOM 退出（第一次尝试）

第一次跑用默认 `SANDBOX_MEMORY_LIMIT=2147483648`（2 GiB）时，
worker 在 `golang.org/x/tools/go/packages.(*loader).parseFiles` 阶段
`fatal error: out of memory`，整个 worker 进程 panic 退出（exit code 2）。

证据（worker logs）：

```text
fatal error: out of memory
golang.org/x/tools/go/packages.(*loader).parseFiles(...)
    /go/pkg/mod/golang.org/x/tools@v0.41.0/go/packages/packages.go:1397
```

容器没有 OOMKilled（`docker inspect` State.OOMKilled=false），是 Go runtime
自己在 rlimit 内 OOM。

**缓解措施已实施**：把 `SANDBOX_MEMORY_LIMIT` 提到 8 GiB（host 19 GiB 富余），
`SANDBOX_TIMEOUT` 从 5m 提到 10m，`SANDBOX_CPU_LIMIT` 从 300s 提到 600s。
重启 worker 后跑同一 gin job，第二次 attempts=1 进入 processing，
progress 推进；最终结果以 worker 终态为准（success / failed），
不在本任务必修范围。

### 2. 关键服务一旦 panic 退出，需要 RecoveryLoop 1 分钟才回收 stale job

worker.go `RecoveryInterval = 1 * time.Minute`。如果 worker 在 executeJob 中段
panic 退出，job 留在 `processing` 状态，新启的 worker 需等下一个 recovery tick
（最多 60 秒）才能 mark stale 并重新 dequeue。这属于已有设计，不在本任务调整范围。

### 3. 仅 LANGUAGE=go worker

drawv3-smoke 当前只 seed 1 个 go worker。如未来要测 python / java / rust / typescript
等其它语言的 code_analysis，需参考主 compose 行 219+ 的 `worker-java-runtime` 等再加。

### 4. Neo4j 数据持久化路径

新增数据卷路径 `./.data-drawv3/neo4j/{data,logs}`。首次 `up -d neo4j`
会自动创建。如需重置 graph，可在 stack down 后 `rm -rf .data-drawv3/neo4j/`。
注意：本次任务**不要 reset DB / 清数据卷**（另一个 subagent 在用 stack 调查 AI 助手 Unknown Error）。

## 回滚步骤（验证用，未执行）

如果 worker / neo4j 引入问题：

```bash
# 1. 停 worker + neo4j（不影响其它 5 服务）
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml \
  stop worker neo4j
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml \
  rm -f worker neo4j

# 2. git revert 本次 commit
git revert <commit-sha>
```

回到 5 服务现状，jobs 表会回到「pending 不被消费」的已知状态，不破坏其它功能。
