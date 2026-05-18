# 命令与工具记录

## 文档信息

- Task ID: 202605181145-fix-diagram-sets-list-empty
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status && git log --oneline -5` | 确认工作区清洁 + 当前 HEAD | 工作区干净 / HEAD f4f5df1 |
| 2 | `docker ps --format ...` | 确认 drawv3-smoke 5 容器在跑 | 5 容器 Up |
| 3 | `PGPASSWORD=postgres docker exec drawv3-postgres psql -U postgres -d codescalpel -c "SELECT source_kind, count(*) FROM diagram_sets GROUP BY source_kind"` | 实测 DB 行数 | builtin 143 / user 4 = 147 |
| 4 | `curl -X POST /api/v1/auth/login` + `curl /api/v1/diagrams?page_size=200` | 后端直 list（修前） | `total=147 items.length=100`（被 100 上限截） |
| 5 | `node /tmp/probe-diagram-sets.mjs` | puppeteer 拦截 API + DOM（修前） | `apiCall page_size=60 total=147 items=60` / `grid cards=60` / header 「147 条」 |
| 6 | 读 `web/.../diagram-sets/page.tsx` + `useDiagramSets.ts` + `service.go` | 定位根因 | 前端 pageSize=60 + 无分页 UI；后端封顶 100 |
| 7 | Edit `page.tsx` L44 `pageSize: 60` → `200` | 修复前端默认 | 成功 |
| 8 | Edit `service.go` L86-88 上限 100 → 500 | 放宽后端上限 | 成功 |
| 9 | `docker compose -p drawv3-smoke ... build server frontend` | rebuild 镜像 | 成功 |
| 10 | `docker compose ... up -d server frontend` | 重启 | 成功 |
| 11 | `curl ?page_size=200`（修后） | 验 AC-1 | `total=147 items.length=147 page_size=200` |
| 12 | `node /tmp/probe-diagram-sets.mjs`（修后） | puppeteer 验 AC-2 + AC-5 | `cards=147 / totalText=147 / items=147` |
| 13 | `node scripts/draw-v3-ui-smoke.mjs` | 回归 AC-3 | 31 pass · 0 fail |
| 14 | `node scripts/draw-v3-saveas-smoke.mjs` | 回归 AC-4 | 8 pass · 0 fail |
| 15 | `cp /tmp/diagram-sets-actual.png .../before.png` 和 `.../after.png` | 截屏归档 | 已落盘 |

## 失败 / 警告记录

- 无失败命令
