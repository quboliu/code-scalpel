# 命令与工具记录

## 文档信息

- Task ID: 202605250150-readme-v1.1-rewrite
- 日期: 2026-05-25

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 生成 task-id | ✅ 202605250150 |
| 2 | `Read README.md TODO` | 读现状 | ✅ |
| 3 | `ls -d */ && ls pkg/ && ls web/` | 顶层 / pkg / web 子目录盘点 | ✅ 22 顶层、18 pkg 子包 |
| 4 | `find web/app/src/app -name 'page.tsx'` | 全部前端路由 | ✅ 56 项（含 root /） |
| 5 | `grep RegisterRoutes pkg/api/` | API 模块挂载 | ✅ 15+ 模块 |
| 6 | `grep -E '^  [a-z-]+:$' deployments/docker-compose.yml` | compose 服务 | ✅ 21 个 |
| 7 | `grep -E 'LANGUAGE=' deployments/docker-compose.yml` | worker LANGUAGE 环境变量 | ✅ go / java / rust |
| 8 | `head cmd/cli/main.go` | CLI 实际能力 | ✅ 仅 auth/config/jobs/projects |
| 9 | `head web/app/.../codesets/[id]/upload/page.tsx` | 验证 upload redirect | ✅ 永久 redirect |
| 10 | `Read docs/access-pages.md` | 现状文档 | ✅ 同样过时 |
| 11 | `codex exec ... 第一轮复审` | 派 codex 找漏 | ✅ 7 项我漏 + 2 项措辞修正 |
| 12 | 写 01/02/03 + 落盘 README/access-pages/check-routes-drift.sh | 实施 | ✅ |
| 13 | `bash scripts/check-routes-drift.sh` | 路由漂移自检 | ✅ code 57 ↔ doc 57，0 mismatch |
| 14 | `grep 内部链接 / compose 服务 / pkg/api 路径` | 静态校验 | ✅ 全部命中 |
| 15 | `codex exec ... 终审` | 派 codex 终审 | ⚠️ "需修改"，找出 6 个事实错误 |
| 16 | `ls example/` | 验证 sample_project | ❌ 不存在 → 改 `example/gin-v1.10.0.zip` |
| 17 | `ls pkg/api/` | 验证 API 源码路径 | ❌ 是子目录不是平铺 .go → 改路径 |
| 18 | `grep 'Group("/draw' pkg/api/drawchat/handler.go` | 验证 draw-chat | ❌ 实际 `/draw-agent` → 改 |
| 19 | `grep 'Group(' pkg/api/profilecard/handler.go` | 验证 profile-card | ❌ 实际 `/projects/:id/space/profile-card` → 改 |
| 20 | 读 `analysis-templates / graph-templates / graph-db/*` page.tsx | 验证 redirect | ❌ 11 个 alive 应改 redirect → 修 access-pages |
| 21 | `bash scripts/check-routes-drift.sh` 第二次 | 修后再校验 | ✅ 仍 0 mismatch |
| 22 | 写 04/05 + 更新 commands.md + 清 TODO | 闭环 | ✅ |
| 23 | `git add / commit / push` | 提交 | 待执行 |
| 24 | `git tag v1.1?` | 用户决定是否打 tag | 待用户确认 |
