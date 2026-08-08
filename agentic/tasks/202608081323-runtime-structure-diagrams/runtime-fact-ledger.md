# 运行时结构事实账本

task-id：`202608081323-runtime-structure-diagrams`

## 证据等级

| 标记 | 含义 | 图中表达 |
| --- | --- | --- |
| S | 正式源码／Dockerfile／Compose 可直接证明 | 实线、正常文字 |
| R | 当前运行栈只读快照 | `snapshot` 注记，不外推为常量 |
| G | Go／Node／JVM 运行时通用机制 | 浅灰虚线框，明确不是项目自定义实现 |

## 图一：全项目进程树

| 事实 | 等级 | 证据 |
| --- | --- | --- |
| Edge 主进程是 `caddy run --config ...` | S+R | `docker-compose.edge.yml`；`docker inspect codescalpel-edge` |
| 正式前端 entrypoint 最终 `exec node server.js`，因此 Node 取代 shell 成为主进程 | S+R | `frontend/docker-entrypoint.sh`；运行快照显示 `next-server` |
| Hocuspocus 镜像以 `npm start` 启动 `node index.js`，运行快照中 npm 为 node 的父进程 | S+R | `deployments/hocuspocus/package.json`、Dockerfile；`docker top` |
| Gin API 是单一 `/app/server` OS 进程 | S+R | `Dockerfile.server`；`docker top` |
| 八个语言 Analysis Worker 容器各有独立 `worker` 主进程 | S+R | `docker-compose.yml` worker services；`docker top` |
| 生产 Compose 的 `SANDBOX_MODE=subprocess` 令每个分析 Job 由 `worker` 启动瞬态 `/app/analyze-runner` | S | Compose；`pkg/sandbox/subprocess.go:SubprocessRunner.Run` |
| Java SootUp 在 analyze-runner 内再启动 `java -jar /opt/sootup-worker.jar` | S | `pkg/analyzer/javasoot/analyzer.go` |
| TypeScript 在 analyze-runner 内再启动 `node /opt/worker-ts/index.js` | S | `pkg/analyzer/typescript/analyzer.go` |
| Rust／C／C++／Python 的 Joern 路径先启动 frontend，再启动 converter | S | `pkg/analyzer/joern/analyzer.go` |
| Go 分析器可直接在 analyze-runner 进程内执行；不是所有语言都一定有第三层子进程 | S | `cmd/analyze-runner/main.go` 与 analyzer registry |
| 分析后布局可启动 `node /opt/layout-forcemap/index.js` 子进程 | S | `pkg/graph/layout/forcemap/client.go` |
| Generation Worker 复用 `worker` binary，但 `WORKER_MODE=generation` 进入独立 processor 组合，不走 Analysis Worker loop | S | Compose；`cmd/worker/main.go:runGenerationWorker` |
| D2 renderer 启动 `d2` CLI 子进程；Mermaid renderer 启动 `mmdc`／Chromium 链；Decompiler 启动 CFR Java 子进程 | S | 三个 renderer 源码 |
| 当前空闲快照没有 analyze-runner／语言引擎子进程，符合“按 Job 瞬态创建”而非常驻 | R | 2026-08-08 13:xx EDT 的 `docker top` |

## 图二：Gin API 并发结构

| 事实 | 等级 | 证据 |
| --- | --- | --- |
| `main` 完成依赖初始化后创建 `appCtx`，启动 API 背景任务 | S | `cmd/server/main.go:run` |
| HTTP server 的 `ListenAndServe` 在显式 goroutine 中运行，主 goroutine 等待 signal／server error | S | `cmd/server/main.go` |
| Gin engine 是 `http.Server.Handler`；middleware 和 handler 沿 `c.Next()` 链在同一次 handler 调用中执行 | S+G | `cmd/server/main.go`、`pkg/api/router.go`、middleware 源码 |
| net/http 负责连接／HTTP2 stream 的 goroutine 调度；不宣称项目手写“一请求必新建 goroutine” | G | Go `net/http` 运行时语义 |
| SSE 是长寿命 HTTP handler，占用的是对应连接／stream handler goroutine，而不是独立 Worker 进程 | S+G | server WriteTimeout 注释与 SSE handlers |
| API 背景 goroutine 包括 graph prewarm、PG cache invalidation listener、diagram runner、thumbnail runner、paradigm dispatcher、routine scheduler | S | `Router.StartBackgroundTasks`、graph service |
| 当前 Compose 设置 generation executor 为 worker，因此 generation processor 不在 API 内运行 | S | Compose `GENERATION_EXECUTOR_MODE=worker`；`RunsInAPI` 条件 |
| PostgreSQL pool 每个 Go 进程设置 max open 100、max idle 10、lifetime 1h | S | `internal/database/postgres.go` |
| 当前 API 快照为 18 goroutines、13 Go threads、GOMAXPROCS 7；仅作观测样本 | R | API `/metrics` |

## 图三：Analysis Worker 任务执行

| 事实 | 等级 | 证据 |
| --- | --- | --- |
| Worker 主进程启动 metrics server、PG LISTEN listener、recovery loop、autoscale loop | S | `cmd/worker/main.go`、`pkg/worker/worker.go`、`pkg/queue/listener.go` |
| pool worker goroutine 数由 min／max 配置限制，按 `pending + busy` 夹在区间内缩放 | S | `reconcilePool`、`scaleToLocked` |
| 当前 Compose：Go 与 TypeScript 为 1..2，其余六种语言为 1..1 | S | `docker-compose.yml` |
| 每个 `workerLoop` 重复 `processNextJob`；无任务时先等 LISTEN/NOTIFY，30s 超时兜底，未配置 listener 才 5s polling | S | `workerLoop`、`waitForWork` |
| claim 使用事务内 `FOR UPDATE SKIP LOCKED`，并把 Job 改为 processing、attempts+1 | S | `pkg/queue/postgres_queue.go:Dequeue` |
| 成功 claim 后为该 Job 启动 heartbeat goroutine | S | `processNextJob` |
| 生产分析路径下载源码后调用瞬态 analyze-runner，并读取 protobuf IR | S | Worker execute path、sandbox subprocess runner |
| 处理成功 MarkSuccess 并通知 API cache invalidation；失败在尝试耗尽前回 pending，最多 3 次 | S | `processNextJob`、queue constants |
| Worker idle 快照约 15–16 goroutines、9–11 OS threads；Go Worker 另显式 `GOMAXPROCS=2` | R+S | `/metrics`、`docker top`、Compose；数值不画成常量 |

## 图四：Go GMP

| 事实 | 等级 | 证据／约束 |
| --- | --- | --- |
| G 是 goroutine，M 是 OS thread，P 持有执行 Go code 所需资源；P 数量由 GOMAXPROCS 决定 | G | Go runtime 通用机制 |
| runnable G 可在 P 的 local run queue／global queue 中等待并发生 work stealing | G | Go runtime 通用机制 |
| 网络 I/O 可由 netpoll 挂起并在 ready 后重新置为 runnable | G | Go runtime 通用机制 |
| blocking syscall 时 runtime 可把 P 交给其他 M，避免把全部 Go work 一起阻塞 | G | Go runtime 通用机制 |
| GC 包含并发阶段与短暂停顿／safepoint 协作，不能画成“GC 全程停止所有 goroutine” | G | Go runtime 通用机制 |
| 项目中的 request／SSE／background／workerLoop／heartbeat 都是 G 的实例，但数量随负载变化 | S+G | 本账本图二、图三证据 |
| 不画 `1 goroutine = 1 thread`，也不画 `1 P = 1 CPU core` 的绝对等号 | G | 准确性限制 |

## 图中禁止出现的结论

- Node.js“只有一个 OS 线程”。
- Gin 为每个 middleware 新建 goroutine。
- 每个 HTTP 请求无条件对应一条新 goroutine。
- Generation Worker 启动 analyze-runner。
- Analysis Worker 是 API 进程内 goroutine。
- 所有语言 analyzer 都是同一种子进程层级。
- 当前快照的 18／13／15 等数字是固定配置。
- G、P、M 一一对应。

## 最终资产指纹

| 资产 | SHA-256 |
| --- | --- |
| `01-runtime-process-map-source-verified.png` | `d80504d573b31a8f764e7af78b235dd9b8c9befa2f0bafc0431ca44fa0710a2b` |
| `01-gin-api-goroutine-model-source-verified.png` | `03d9934b62ca587dd2bd3d289e77e62a7d10b45b9eef761fd678da903fda0220` |
| `01-analysis-worker-concurrency-source-verified.png` | `40de74bad8dfa269de66d80a2c4cc11f831ec588ce740fca244adf06ccd8e70b` |
| `01-go-gmp-scheduling-source-verified.png` | `82a3d31c6cff6ff9ee953d1c027e2c0ae2614d957112ce231ca59c95fa748297` |

四张资产均为 1536×1024、8-bit RGB、non-interlaced PNG。目标文件已与最终 Image Gen 输出逐字节比较，结果一致。
