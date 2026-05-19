# 命令与工具记录

## 文档信息

- Task ID: 202605182225-seed-builtin-verify-and-fix
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 取当前时间作 task-id 前缀 | ✅ 得到 `202605182225` |
| 2 | `mkdir -p docs/change/202605182225-seed-builtin-verify-and-fix` | 建任务目录 | ✅ |
| 3 | `find . -type d -iname 'sample*' / 'builtin*' / 'bootstrap*' / 'seed*'` | 定位 seed fixture 目录 | ✅ 找到 `internal/bootstrap/templates/` |
| 4 | `find internal/bootstrap/templates -type f \| awk -F. '{print $NF}' \| sort \| uniq -c` | 统计各类型 fixture 文件数 | ✅ 77 d2 / 38 dot / 20 mmd / 10 md ×2 / 2 puml |
| 5 | `grep -RE 'TableName\|kind=' internal/bootstrap/*.go` | 确认每个 seed 函数的目标表 | ✅ 见 02-current-state.md |
| 6 | `grep -nE 'bootstrap\.' cmd/server/main.go` | 取启动序列里 seed 调用顺序 | ✅ 见 02-current-state.md |
| 7 | `grep -E 'graph-templates\|analysis-templates' web/app/src/components/layout/top-navbar.tsx` | 确认 navbar 入口存在 | ✅ /graph-templates + /analysis-templates 均为 navbar 入口 |
| 8 | `docker compose up --build -d`（第一次）| 重建项目 | ❌ `worker-java-runtime: already exists` —— 4 个 worker service 共享 image tag，BuildKit 并行 export 撞车，frontend builder 被 CANCELED |
| 9 | `grep -B1 -A8 'worker:\|worker-rust\|worker-java\|generation-worker' deployments/docker-compose.yml` | 定位 4 个 worker service 都声明同一 image | ✅ 根因确认 |
| 10 | `Edit deployments/docker-compose.yml` ×3 | 删除 worker-java/worker-rust/generation-worker 的 build 段，只保留 image 引用 | ✅ |
| 11 | `docker compose config --quiet` | 校验 compose 语法 | ✅ ok |
| 12 | `docker compose down --remove-orphans` | 清理上次失败的残留 | ✅（已无残留） |
| 13 | `docker compose up --build -d`（第二次）| 重建项目 | ✅ 14 service 全 Started，3 keys Healthy |
| 14 | `docker logs codescalpel-server \| grep Seeded` | 取 seed 完成日志 | ✅ diagram_sets 137 + 6、documents 20 |
| 15 | `docker exec codescalpel-postgres psql -c "SELECT engine, source_kind, COUNT(*) ..."` | 数据库计数 | ✅ 143 / 20 / 7 / 0 |
| 16 | `curl -X POST http://localhost:8080/api/v1/auth/login -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}'` | 拿 admin token | ✅ JWT 327 字符 |
| 17 | `curl /api/v1/diagrams?source_kind=builtin&pageSize=200 -H "Authorization: Bearer $TOKEN"` | 验 diagram-sets 入口 | ✅ total=143 |
| 18 | `curl /api/v1/document-collections + /:id/documents` | 验 doc-collections 入口 | ✅ 1 collection / 20 documents |
| 19 | `curl /api/v1/agent/card-decks` | 验 analysis-templates 入口 | ✅ 7 张（5 analysis + 2 generation） |
| 20 | `curl /api/v1/templates?kind=diagram` | 验 graph-templates 入口 | ✅ 0（与现状一致） |
| 21 | `curl -o /dev/null -w "%{http_code}" http://localhost:3000/...` × 4 | 前端 SSR HTTP 码 | ✅ 4 个页面均 200 |
| 22 | `docker restart codescalpel-server` | 触发幂等性二次启动 | ✅ |
| 23 | 二次查 4 张表计数 | 验幂等性 | ✅ 143/20/7/0 完全不变 |

> 验证完成后，4 个前端页面对应 builtin 数据全部就绪。具体验证矩阵见 04-verification.md。
