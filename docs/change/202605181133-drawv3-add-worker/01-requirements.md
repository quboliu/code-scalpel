# 需求分析 — drawv3-smoke 加 worker 服务

## 文档信息

- Task ID: `202605181133-drawv3-add-worker`
- 任务等级: **P 级**（部署配置变更）
- 日期: 2026-05-18
- 分支: `feat/draw-v3-agent-redesign`

## 需求背景

drawv3-smoke 隔离 stack（`deployments/docker-compose.drawv3-smoke.yml`）目前只起 5 服务：
postgres / minio / plantuml / server / frontend。**没有 worker 服务**。

后果：通过 server 创建的 `code_analysis` job 进入 `jobs` 表后无人 `Dequeue`，
持续保持 `pending` 状态。一手证据：

```text
                  id                  | language | status  | attempts | started_at | locked_at
--------------------------------------+----------+---------+----------+------------+----------
 1dbde0f3-9afa-438e-850c-bc5eee24a53a | go       | pending |        0 |            |
```

- `attempts=0` → 没人尝试处理
- `locked_at=null` / `started_at=null` → 没人调用 `queue.Dequeue`
- 已观察 pending 超过 12 分钟

根因：`pkg/worker/worker.go:228` 的 `w.queue.Dequeue(ctx, w.language)` 由
`cmd/worker/main.go` 这个独立 binary 调用；drawv3-smoke compose 没起这个 binary 的容器。

## 目标

1. 让 drawv3-smoke 内 `code_analysis` 任务能被实际 Dequeue 并尝试执行
2. 不影响其它 4 个已稳定运行的服务（zero downtime for them）
3. 不破坏 drawv3-smoke 「轻量隔离 stack」的定位（不引入过多重容器）
4. 不需要 LLM 凭证即可让 worker 服务起来

## 非目标

1. 不要求 analyzer 端到端 success —— job 跑失败但 `attempts > 0` /
   `locked_at != null` / `started_at != null` 也视作 worker 服务起对了
2. 不为所有 6 种语言起 worker —— 本次仅 seed 一个 `LANGUAGE=go` 的 worker
3. 不引入 Neo4j 容器到 drawv3-smoke（如果 worker 启动允许 lazy neo4j）
4. 不引入 Prometheus / Grafana / generation-worker / d2-renderer
5. 不改 `cmd/worker/main.go`、`pkg/worker/`、analyzer 实现

## 输入输出

### 输入

- 现状 compose: `deployments/docker-compose.drawv3-smoke.yml`
- 主 compose worker 范例: `deployments/docker-compose.yml` 行 171-217
- worker Dockerfile: `deployments/docker/Dockerfile.worker`
- worker 入口: `cmd/worker/main.go`
- pending job: gin (id `1dbde0f3-9afa-438e-850c-bc5eee24a53a`, language=`go`)

### 输出

- 1 个新 worker 服务定义（service name: `worker`，container name: `drawv3-worker`）
- 镜像 tag: `code-scalpel-worker:drawv3`
- `LANGUAGE=go`、`SANDBOX_MODE=process`
- depends_on: postgres healthy + minio healthy（Neo4j 视情况）

## 影响范围

- `deployments/docker-compose.drawv3-smoke.yml`: 新增 worker service block 和 file header 注释更新
- drawv3-smoke docker stack 多 1 个容器（drawv3-worker）
- 数据库: 写入 jobs 表的 status / attempts / locked_at / started_at 字段
  （不改 schema，只是触发已有列被填）
- 不改 server / frontend / plantuml / minio / postgres 任何配置

## 约束条件

1. **不能停 server / frontend / postgres / minio / plantuml** —— 另一个 subagent 在
   同一 drawv3-smoke stack 上调查「AI 助手 Unknown Error」，需要保持现有服务在线
2. **不能 reset DB / 清数据卷** —— 同上理由
3. **不能碰** `pkg/api/drawchat/`、前端 chat 组件、`internal/bootstrap/`、`cmd/server/main.go`
4. **凭证纪律**：worker 不需要 LLM 凭证；如必须传环境变量用 `${VAR:-}` 模式，
   绝不 echo / 落盘明文（遵循 `feedback-llm-creds-handling`）
5. 文档用新加坡中文
6. commit message 含 `task: 202605181133-drawv3-add-worker`

## 风险点

| 风险 | 影响 | 缓解 |
|---|---|---|
| worker 启动时强依赖 Neo4j（cmd/worker/main.go:84-89 `os.Exit(1)` on Neo4j connect 失败） | worker 容器起不来 | 验证 neo4j-go-driver v5 lazy 连接行为；若必须实连则给一个 dummy URI 并接受 EnsureIndexes Warn；最坏情况回退加 neo4j 服务 |
| analyzer 跑 go 项目缺工具（go toolchain / git / pkgconfig 等） | job 状态 failed | 不在本次必修范围，写到「已知限制」即可 |
| docker engine 锁冲突（与另一个 subagent 并发操作 stack） | compose 命令失败 | 操作前先 `docker ps \| grep drawv3` 看现状；遇锁 retry 1 次 |
| worker 镜像首次 build 较慢（gotip download） | build 阶段耗时 | 接受；只 build 一次后续 cached |
| Neo4j 连接失败后 worker 进入 graph write 阶段崩溃 | 不影响 dequeue 验证（已 attempts>0） | 接受；写到 04 |

## 验收标准

### 必须满足（症状级）

1. `docker ps` 显示 `drawv3-worker` 容器 Up
2. `docker logs drawv3-worker` 显示 `connected to PostgreSQL` 和
   `starting analysis worker` 字样
3. 数据库查询 gin job 状态满足以下**任一**：
   - `status='success'`（最优）
   - `status='failed'` 且 `attempts > 0`、`error_message != null`
   - `status='processing'`（dequeue 进行中）
4. `jobs` 表中 gin job 的 `locked_at` 或 `started_at` 至少一个非 null
5. 回归 smoke 仍通过：
   - `node scripts/draw-v3-ui-smoke.mjs` 显示 31/31
   - `node scripts/draw-v3-saveas-smoke.mjs` 显示 8/8

### 不强制满足

- analyzer 实际跑出 nodes/edges 进 Neo4j
- 索引数据真的进了 diagram_embeddings

### 部署证据

- compose build worker 日志成功
- compose up -d worker 日志成功
- worker 容器 logs 截取关键 startup 行
- 修复前/修复后 jobs 表对比截图（文本形式）
