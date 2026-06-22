# commands.md

> 任务：202606202109-zod-facts-reseed-track1-live。凭证只走 shell/env，未 echo/落盘明文。

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls` 仓库根 / `agentic/tasks/_template` / `internal/bootstrap` | 摸目录与 seed 文件 | 找到 `seed_typescript_codeset.go` 等 |
| 2 | `find -iname "*zod*"` | 找 zod 源/fixture | `example/zod-3.25.76.zip` |
| 3 | Read `seed_typescript_codeset.go` / `seed_demo_codeset.go` | 看 seed 机制 | seed=建 job 非灌 facts；幂等键=匹配指纹成功 job |
| 4 | `grep` worker-ts/index.ts package/node_modules 逻辑 | 定位 Track 1 实现 | 按目录派包 + isExternalPath/isProjectSourceFile |
| 5 | Read `deployments/docker/worker-ts/index.ts`（全） | 通读 Track 1 | 确认排 .d.ts/源根外/node_modules |
| 6 | `git log -- worker-ts/index.ts` | Track 1 提交史 | 5c23ef30 / 58c76039 修包归属 |
| 7 | `grep` worker-ts 调用方 + Read `pkg/analyzer/typescript/analyzer.go` | worker 怎么调 worker-ts | `exec node /opt/worker-ts/index.js --source --emit proto` |
| 8 | Read `pkg/graph/neo4j/writer.go`（前 130 行）+ grep detectDeletions | 写 Neo4j 路径 | WriteIR 全量含 ClearProject；worker 用 WriteIRIncremental |
| 9 | Read `pkg/api/job/handler.go` / `service.go` / `dto.go` | API 触发分析路径 | **DTO oneof 不含 typescript**（阻死 API 触发）；force 跳过源未变 |
| 10 | Read `pkg/worker/worker.go:890-1009` | worker 编排 | 下载 S3→Analyze→WriteIRIncremental |
| 11 | grep 读路径 `WHERE NOT n:Deleted` + Read `code_display_projection.go` / `analysis.go:140` | 验证读模型过滤 | 活视图过滤 :Deleted；ListPackages cypher |
| 12 | Read `internal/models/job.go` + grep `postgres_queue.go` | jobs 表列 + Dequeue + NOTIFY | Dequeue 只按 status+language；channel=`job_ready_<lang>` |
| 13 | `docker ps` | 看运行容器 | worker-ts/server/neo4j/postgres 均 Up |
| 14 | `docker exec worker-ts grep Track1 标记 /opt/worker-ts/dist/index.js` | 部署 dist 是否含 Track 1（只读） | grep=10 → 已部署，无需重建 |
| 15 | curl `POST /auth/login` + `GET /projects`（只读，token 走 shell） | 找 zod 项目 | id=ba927a56-422f-4b14-ac05-af72bc28f7f1 |
| 16 | curl `GET /graph/analysis/packages`（只读） | 当前包结构 | 136 包；真实包仅 1（`source`，345 文件） |
| 17 | curl `GET /jobs`（只读） | job 史 | 1 行 success（2026-05-28） |
| 18 | curl `GET /graph/code`（只读）+ python 扫描 | 泄漏检查 | 38+ 条 node_modules/typescript/lib 泄漏 |
| 19 | `docker exec neo4j cypher-shell`（只读尝试） | 想直连对账 | auth 锁定失败 → 改用 API 等价验证 |
| 20 | `docker exec postgres psql`（只读 SELECT） | 读 jobs 行 + commit_hash | commit_hash=83ababa28...:9735580；0 活跃 job |
| 21 | `unzip -l example/zod-3.25.76.zip` | 预估包数 | monorepo，~36 源目录 → 期望 ~30+ 包 |
| 22 | Write `reseed-zod-track1.sh` + 五件套文档 | 产出工具与文档 | 完成 |
| 23 | `bash reseed-zod-track1.sh`（dry-run，只读，**未写库**） | 校验脚本逻辑 | 体检通过、BEFORE 坏状态正确呈现、SQL+commit_hash 复用正确 |

说明：第 19 条失败（cypher-shell auth 锁定），已用第 15-18 的 API 只读路径完成等价验证。
全程未执行任何写库/重生成；第 23 条脚本默认 dry-run，未设 `CONFIRM_RESEED=1`。
