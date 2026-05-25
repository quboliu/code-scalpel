# 命令与工具记录

## 文档信息

- Task ID: 202605190202-diagramset-fusion-fixes
- 日期: 2026-05-19

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id | ✅ 202605190202 |
| 2 | Subagent code review | 找 finding | ✅ 3 P0 + 4 P1 |
| 3 | Edit `pkg/api/diagramset/service.go` | 加 ErrBuiltinReadOnly + Update/Delete guard | ✅ |
| 4 | Edit `versions_service.go` | CreateVersion guard + SELECT FOR UPDATE | ✅ |
| 5 | Edit `handler.go` / `versions_handler.go` | 403 翻译 | ✅ |
| 6 | Edit `internal/models/diagram_set.go` | Slug → *string | ✅ |
| 7 | Edit `middleware/deprecation.go` | sunset time.Time + http.TimeFormat | ✅ |
| 8 | Edit 4 caller (template/extraction/doclink/workspace) | 改 time.Date 调用 + 加 time import | ✅ |
| 9 | Edit `workspace/diagram_set_bindings.go` | switch err 类型 | ✅ |
| 10 | Edit `bootstrap/ensure_diagram_set_versions.go` | 包 db.Transaction | ✅ |
| 11 | Write `graph-templates/[templateId]/page.tsx` | redirect query 兜底 | ✅ |
| 12 | Edit `diagram-sets/page.tsx` | 解析 from=legacy + amber banner | ✅ |
| 13 | `go build ./...` | 编译检查 | ✅ |
| 14 | `docker compose build server frontend` | 构建镜像 | ✅ |
| 15 | `docker compose up -d --force-recreate server frontend` | 重启 | ✅ |
| 16 | curl PATCH/DELETE/POST /diagrams/<builtin> | P0-1 验收 | ✅ 全 403 |
| 17 | curl POST /diagrams 两条无 slug | P0-2 验收 | ✅ 两条 NULL |
| 18 | curl POST /diagrams/<user>/versions | P0-3 验收 | ✅ v1 创建 + 主表同步 |
| 19 | curl -D - /api/v1/templates | P1-4 Sunset 格式 | ✅ IMF-fixdate |
| 20 | curl /graph-templates/abc-test-uuid | P1-6 redirect | ✅ RSC + query |
| 21 | docker logs codescalpel-server | P1-7 backfill 无副作用 | ✅ 无日志 |
| 22 | psql DELETE 测试 user diagram | 清理 | ✅ 回 143 builtin |
| 23 | Write 04 / 05 / commands.md | 落盘 | ✅ |
| 24 | `git commit` + `git push` | 落地 | 待执行 |

## 失败记录

- Sunset 第一次改时忘了加 `time` import，4 个 caller 编译报错 → 显式查 grep 后逐个加 import → 第二次 build pass
