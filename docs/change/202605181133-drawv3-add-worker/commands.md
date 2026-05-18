# 命令与工具记录

## 文档信息

- Task ID: `202605181133-drawv3-add-worker`
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令 / 工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status && git log --oneline -5 && git branch --show-current` | 确认当前分支干净、最近 commit | ✅ feat/draw-v3-agent-redesign clean |
| 2 | `docker ps --format ... grep drawv3` | 确认现状 5 服务 Up | ✅ drawv3-server/frontend/plantuml/postgres/minio Up |
| 3 | `mkdir -p docs/change/202605181133-drawv3-add-worker` | 创建任务目录 | ✅ |
| 4 | `PGPASSWORD=postgres docker exec drawv3-postgres psql ... SELECT * FROM jobs` | 修复前 jobs 表证据 | ✅ gin job pending attempts=0 |
| 5 | Read deployments/docker-compose.drawv3-smoke.yml | 读现状 compose | ✅ 174 行 5 service |
| 6 | Read deployments/docker-compose.yml （行 150-350） | 学主 compose worker / generation-worker 范式 | ✅ |
| 7 | Read cmd/worker/main.go | 理解 worker startup 流程 | ✅ Neo4j 强依赖（os.Exit(1) on connect 失败） |
| 8 | Read deployments/docker/Dockerfile.worker | 确认镜像 build 方式（gotip） | ✅ |
| 9 | Read pkg/worker/worker.go 行 200-280 | 理解 Dequeue 调用点 + RecoveryInterval | ✅ |
| 10 | `grep -rn "SANDBOX_MODE" internal/config/ pkg/sandbox/` | 找 sandbox 模式选项 | ✅ "none" / "process" / "container" |
| 11 | Read pkg/sandbox/sandbox.go | 确认 process 模式可用 | ✅ |
| 12 | `grep -n "Neo4j" cmd/worker/main.go` | 找所有 neo4j 引用 | ✅ |
| 13 | Read pkg/graph/neo4j/client.go | 确认 NewDriverWithContext lazy 行为 | ✅ |
| 14 | Edit compose: header 注释更新 | 5 → 6 服务说明 | ✅ |
| 15 | Edit compose: 加 worker service block | 第一版方案 A（无 neo4j） | ✅ |
| 16 | `docker compose ... config --quiet` | yaml 语法校验 | ✅ VALID |
| 17 | `docker compose ... build worker` | build 镜像 | ✅ Built (14s 缓存) |
| 18 | `docker compose ... up -d worker` | 启 worker | ✅ Started |
| 19 | `docker logs drawv3-worker` | 观察 startup | ⚠️ Neo4j EnsureIndexes 重试 30s/index × 21 ≈ 10 分钟 |
| 20 | `grep -c "CREATE INDEX" pkg/graph/neo4j/client.go` | 数 index 数 | ✅ 21 个 |
| 21 | Edit compose: 改方案 B —— 加 neo4j 服务 | 修正方案 | ✅ |
| 22 | Edit compose: worker NEO4J_URI bolt://neo4j:7687 + depends_on neo4j | 配套修改 | ✅ |
| 23 | `docker compose ... config --quiet` | 重新校验 yaml | ✅ VALID |
| 24 | `docker compose ... stop worker && rm -f worker` | 停旧 worker | ✅ |
| 25 | `docker compose ... up -d neo4j` | 启 neo4j | ✅ Started |
| 26 | until-loop poll `docker inspect drawv3-neo4j` health | 等 neo4j healthy | ✅ ~15s healthy |
| 27 | `docker compose ... up -d worker` | 再启 worker | ✅ depends_on 全 healthy 后 Started |
| 28 | `docker logs drawv3-worker` | 观察 startup（含 sandbox / queue listener） | ✅ 6 步全 OK |
| 29 | PG SQL query → 看 jobs 表 | 证实 Dequeue 发生 | ✅ status=processing attempts=1 |
| 30 | `node scripts/draw-v3-ui-smoke.mjs` | UI 回归 smoke | ✅ 31/31 pass |
| 31 | `node scripts/draw-v3-saveas-smoke.mjs` | SaveAs 回归 smoke | ✅ 8/8 pass |
| 32 | `docker logs drawv3-worker \| grep -E "panic\|fatal\|OOM"` | 查 worker 是否 panic | ⚠️ "fatal error: out of memory" 在 parseFiles |
| 33 | `free -h && docker stats --no-stream` | 看 host / 容器 mem | ✅ host 19Gi free 11Gi |
| 34 | `docker inspect drawv3-worker --format ...State.OOMKilled` | 是否容器 OOM | ⚠️ false（Go runtime 自己 OOM） |
| 35 | Edit compose: SANDBOX_MEMORY_LIMIT 2GiB → 8GiB | 提高内存上限 | ✅ |
| 36 | `docker compose ... up -d --force-recreate worker` | 重启 worker 让新 mem 限制生效 | ✅ |
| 37 | until-loop poll job status until terminal | 等 job 进 success / failed | ⏳ 后台跑（recovery 60s 节奏） |
| 38 | Write 5 份交付文档 + commands.md | 完成 P 级流程 | ✅ |

## 失败 / 异常命令

| 命令 | 失败原因 | 处理 |
| --- | --- | --- |
| 第一次 worker startup（方案 A） | Neo4j 不可达 → EnsureIndexes 每个 index 重试 30s × 21 ≈ 10 分钟才进主循环；本应可用但用户体验不佳 | 改方案 B 加 neo4j 服务 |
| 第一次 worker 执行 gin job | go analyzer parseFiles OOM panic（默认 SANDBOX_MEMORY_LIMIT=2GiB 不够） | 调到 8GiB；写到「已知限制」 |

## 工具记录

- `docker compose` v2（compose plugin）— build / up / config / stop / rm
- `docker exec drawv3-postgres psql` — 直接查 jobs 表
- `docker logs drawv3-worker` — 查 worker 启动 / panic 日志
- `docker inspect` — 查容器 health / exit 状态
- `node scripts/draw-v3-{ui,saveas}-smoke.mjs` — 前端 puppeteer smoke 脚本
- Read / Edit / Write — Claude Code 内置文件操作
- 本任务**不使用** sed / awk / cat 等 shell 工具修改文件
- 本任务**不涉及**任何 LLM 凭证；worker 不需要凭证

## 凭证纪律遵守情况

- 全过程没 echo 任何凭证
- 没把 `.api_key` 内容写到任何文件
- worker 服务定义里没引用 LLM_KEY / DEEPSEEK_API_KEY 等
- 唯一硬编码字符串 `Admin123456!`（neo4j / minio）已经是 drawv3-smoke
  约定的 demo 弱口令，与现有 server / minio 配置一致，不算新增凭证泄露
