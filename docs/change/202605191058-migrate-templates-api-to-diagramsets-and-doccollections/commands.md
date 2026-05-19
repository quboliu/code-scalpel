# 命令与工具记录

## 文档信息

- Task ID: 202605191058-migrate-templates-api-to-diagramsets-and-doccollections
- 日期: 2026-05-19

## 命令记录

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `docker compose ps` / `docker ps` | 摸底容器状态 | ✅ 全 up |
| 2 | `docker exec ... psql -tAc "SELECT 'generation_runs', COUNT(*) FROM generation_runs UNION ALL ..."` | 摸 DB 存量数据 | ✅ generation_runs 0 / card_decks.template_id 全 NULL / diagram_set_versions 143 / documents 20 |
| 3 | `docker exec ... psql -c "\d generation_runs"` / `"\d card_decks"` | 摸表 schema + FK | ✅ 老 FK 到 templates/template_versions 确认；NOT NULL 约束确认 |
| 4 | `grep -rE "TemplateID\|TemplateVersionID\|models.Template[^a-zA-Z]" pkg/ internal/` | 列举所有需改文件 | ✅ 45 处 / 10 文件 |
| 5 | `grep -nE "ExecutionData\|execData\.\|\.Template\.\|\.Version\." pkg/generation/*.go` | 列举 runtime 层引用 | ✅ 全列 |
| 6 | Edit `internal/models/generation_run.go` | 改 4 字段 + 加 ReferenceDocumentIDs | ✅ |
| 7 | Edit `internal/models/card_deck.go` | 改 3 字段 | ✅ |
| 8 | Edit `pkg/agent/session.go:273` | CopyCardDeck 拷贝字段更名 | ✅ |
| 9 | Write `internal/bootstrap/migrate_template_to_diagramset_columns.go` | 写 idempotent migration | ✅ |
| 10 | Edit `cmd/server/main.go` | 在 AutoMigrate 之前调 migration | ✅ |
| 11 | Edit `internal/bootstrap/seed_card_decks.go` | 硬删 gen-* + seed paper | ✅ |
| 12 | Edit `pkg/generation/orchestrator.go` | executionData struct + loadExecutionData + meta 字段 + ptrStr 帮手 + loadReferenceDocumentsForRun | ✅ |
| 13 | Edit `pkg/generation/prompt.go` | .Template → .DiagramSet；D3 ref docs 注入 prompt | ✅ |
| 14 | Edit `pkg/generation/renderer.go` | .Template → .DiagramSet 多处 + meta 字段 | ✅ |
| 15 | Edit `pkg/generation/exports.go` | LoadExecutionDataFromDB 签名 + 加载 ref docs | ✅ |
| 16 | `go build ./pkg/generation/...` | 验证 M1 收口 | ✅ 无错 |
| 17 | Write `pkg/api/generation/dto.go` | 全文重写 DTO | ✅ |
| 18 | Edit `pkg/api/generation/service.go` | errors 重命名 + CreateRun/RetryRun/CreateRevisionRun 全链路 + findVisibleDiagramSet + findDiagramSetVersion + validateAndSerializeReferenceDocumentIDs | ✅ |
| 19 | Edit `pkg/api/generation/handler.go` | 两处错误映射改 ErrGenerationDiagramSet* | ✅ |
| 20 | `go build ./pkg/api/generation/...` | 验证 M2 收口 | ❌→✅ 首次因 handler 第二块未替换；二次成功 |
| 21 | Edit `pkg/agent/generation_tools.go` | 工具签名 + execGenerateWithTemplate + parseCommaSeparatedUUIDs | ✅ |
| 22 | Edit `pkg/agent/engine.go executeCardStrategy` | vars map 注入 diagram_set_id / version / reference_document_ids | ✅ |
| 23 | Edit `pkg/agent/tools/generation.go` + `helpers.go` | 镜像 generation_tools 改造（独立 tools 路径） | ✅ |
| 24 | `go build ./...` | 整库回归 | ❌→✅ 顺次修了 pkg/api/artifact (dto+service+handler) + pkg/api/observability/service.go：run.Template → run.DiagramSet 等；最终 PASS |
| 25 | Edit `pkg/api/artifact/dto.go` | ArtifactRunSummary template_* → diagram_set_* | ✅ |
| 26 | `sed -i 's/Preload("GenerationRun.Template")/.../' pkg/api/artifact/service.go` | 批量改 Preload 链 | ✅ |
| 27 | Edit `pkg/api/artifact/service.go` Template Basis 段 | renderer 文本部分 | ✅ |
| 28 | Edit `pkg/api/artifact/handler.go` | 改两处错误映射 | ✅ |
| 29 | Edit `pkg/api/observability/service.go` | TemplateName: run.DiagramSet.Name | ✅ |
| 30 | `go build ./...` | M5 build 收口 | ✅ |
| 31 | `go test ./pkg/agent/ -count=1` | agent 测试 | ✅（首次 flake，重跑 PASS） |
| 32 | `docker compose build server` | 后端镜像重建 | ✅ |
| 33 | `docker compose up -d server && sleep 3 && docker logs codescalpel-server` | 重启 + 看日志 | ✅ migration log + autoMigrate 成功 |
| 34 | `psql -c "\d generation_runs"` + `psql -c "\d card_decks"` | 验 schema 落地 | ✅ 列名 + FK 全更新；reference_document_ids 列在 |
| 35 | `psql -tAc "SELECT slug FROM card_decks ORDER BY slug;"` | 验 paper 卡 seed + 老卡删 | ✅ |
| 36 | `git add -A && git commit ... && git push` | 后端 commit | ✅ 48f41d1 之后落地（24 文件 + 3 docs，1526 + 325 deletions） |
| 37 | Edit `web/app/src/lib/api.ts` | api.generation.create 类型 + api.diagramSets.list 新增 | ✅ |
| 38 | Write `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx` | 全文重写 Studio | ✅ |
| 39 | Write `web/app/src/app/(dashboard)/codesets/[id]/agent/run/[slug]/page.tsx` | 全文重写 agent run page | ✅ |
| 40 | Edit `web/app/src/lib/i18n.tsx` | 8 keys × 2 locale | ✅ |
| 41 | `docker compose build frontend` | 前端镜像重建 | ❌→✅ 首次因 GraphEngine 类型 narrow；修了 studio + agent run page 的 engineKey 后 PASS |
| 42 | `docker compose up -d frontend && docker logs codescalpel-frontend` | 重启前端 | ✅ Next.js Ready in 46ms |
| 43 | `curl /api/v1/auth/login` | 摸 demo 凭证 | ❌→✅ 首次邮箱猜错 demo@..., 实际是 admin@codescalpel.local |
| 44 | `curl /api/v1/diagrams?page_size=3` | 验后端 list | ✅ 143 行 items |
| 45 | `curl /api/v1/agent/card-decks` | 验 card_decks 落地 | ✅ paper 在 / gen-* 已删 |
| 46 | Write 04 / 05 / commands.md | 闭环交付 | ✅ |

## 失败 / 学到的

1. **frontend build 首次失败：`GraphEngine` 类型不接受 `'markdown'`**
   - `engineKey === 'markdown'` 报「This comparison appears to be unintentional」
   - 修复：在 cast 到 GraphEngine 之前先用 raw string 比较，cast 只在喂给 GraphRenderer 组件那一步发生

2. **Edit replace_all 不一定吃所有出现位置**
   - pkg/api/generation/handler.go 里两个 case 块的 JSON 包装文案不同（"BadRequest" vs "Conflict"），所以模式不匹配，第一块替换后第二块还残留。需要二次 Edit。
   - 教训：用 replace_all 时先确认 old_string 是否真的全局唯一/对称；不对称时要分两次或单独命中

3. **首次猜错 demo 邮箱**
   - 凭脑补 `demo@code-scalpel.local`，实际是 `admin@codescalpel.local`
   - 教训：CLAUDE.md 的"靠证据不靠猜测"调试纪律不只适用于 bug 修复——凭证猜测也是同一类反模式，应该先 `grep DEMO_USER deployments/docker-compose.yml` 拿到

4. **未交付独立回滚 SQL 文件**
   - 03-design 里写了完整反向 SQL，但没单独落到 `scripts/rollback-*.sql`
   - 05-delivery 把这个标为遗留待办；实际部署生产时应补
