# 05 交付总结与闭环 — templates API 等价替换 + paper 卡上线

## 文档信息

- Task ID: 202605191058-migrate-templates-api-to-diagramsets-and-doccollections
- 任务级别: A 级（多文件 + 后端契约 + DB schema 变更，但因 0 行存量数据降低实际风险）
- 日期: 2026-05-19
- 前置任务: 202605182307（templates → diagram-sets 主融合）+ 202605190202（fusion P0/P1 hotfix）+ 202605190346（i18n + fault injection 测试）
- 后续依赖任务: M7 物理下线 templates 表 + pkg/api/template 包

## 变更说明

### 改了什么

把 Studio + agent 卡组对老 `api.templates` 的依赖全链路替换为 `api.diagramSets` + `api.docCollections + api.documents`。借势把 `gen-diagram` / `gen-document` 两个老卡组替换为统一的 `paper` 卡：

| 维度 | 改动 |
| --- | --- |
| 数据 model | `GenerationRun.TemplateID/Version` → `DiagramSetID/Version`；新增 `ReferenceDocumentIDs`（jsonb）；`CardDeck` 同上 |
| DB schema | RENAME COLUMN + DROP/ADD FK，新增 reference_document_ids 列；idempotent SQL 在 AutoMigrate 之前跑 |
| 运行时 | `pkg/generation.ExecutionData`：`Template/Version` → `DiagramSet/DiagramSetVersion`；新增 `ReferenceDocuments []models.Document`；prompt.go 把 reference docs 追加为 prompt context |
| API DTO | `template_id` → `diagram_set_id`；新增 `reference_document_ids` (max 5, jsonb) |
| Errors | `ErrGenerationTemplate*` → `ErrGenerationDiagramSet*` + 新增 `ErrGenerationReferenceDocumentNotFound` |
| agent 工具 | `generate_with_template` 参数 `template_id` → `diagram_set_id`，新增 `reference_document_ids` |
| agent engine | `executeCardStrategy` vars map 注入新键，从 options + deck 双源解析 |
| seed | 硬删 `gen-diagram` / `gen-document`，新增 `paper` 卡（4 步） |
| 前端 | `/codesets/[id]/studio` 重写为 D3 UI（图集模板下拉 + 参考文档 chip 多选） |
| 前端 | `/codesets/[id]/agent/run/[slug]` 镜像同上，SSE 流式行为不变 |
| 前端 lib | `api.diagramSets.list` 新增；`api.generation.create` 接受新 schema |
| i18n | 8 条新 key × 2 locale = 16 条 |

### 为什么这么改

1. **修复沉默失败**：之前任务（202605182307）把 diagram 数据迁到 `diagram_sets` 表，但 Studio + agent 卡组没切，调老空表 → 下拉空白下生成不了任何东西
2. **消除入口冗余**：gen-diagram + gen-document + Studio 三个"挑模板生成"入口语义重复，paper 卡统一替代
3. **document 概念断裂的产品方向（D3）**：老 templates(kind='document') 是「prompt 模板」，新 documents 是「内容资产」——不强行做 versions 对称，改成"参考资料 context"语义，与 doc-collection 知识库定位一致

### 改动的文件

后端（24 个文件 + 1 新建 migration）：
- `internal/models/generation_run.go` / `card_deck.go`
- `internal/bootstrap/migrate_template_to_diagramset_columns.go`（新建）
- `internal/bootstrap/seed_card_decks.go`
- `cmd/server/main.go`
- `pkg/generation/{exports,orchestrator,prompt,renderer}.go`
- `pkg/api/generation/{dto,service,handler}.go`
- `pkg/api/artifact/{dto,service,handler}.go`
- `pkg/api/observability/service.go`
- `pkg/agent/{engine,generation_tools,session}.go`
- `pkg/agent/tools/{generation,helpers}.go`

前端（4 个文件）：
- `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx`（重写）
- `web/app/src/app/(dashboard)/codesets/[id]/agent/run/[slug]/page.tsx`（重写）
- `web/app/src/lib/api.ts`（generation.create 类型 + diagramSets.list 新增）
- `web/app/src/lib/i18n.tsx`（16 行新 key）

文档（5 份 + commands.md）。

### 是否有配置/接口/数据变更

| 类别 | 详情 |
| --- | --- |
| DB schema | **有**：generation_runs / card_decks 列名变 + FK 重建 + reference_document_ids 列新增；0 行存量无破坏 |
| 公共 API | **有**：`POST /api/v1/projects/:id/generation/runs` 请求体字段名变（template_id → diagram_set_id） |
| 公共 API | **有**：`GET /api/v1/agent/card-decks` 不再返回 gen-diagram / gen-document，新增返回 paper |
| 配置 | 不动 |
| 数据 | **有**：硬删 2 个老卡，seed 1 个新卡。无用户数据丢失（card_decks.template_id 之前全 NULL） |

### 回滚预案

由于 0 行存量数据，回滚成本极低：

1. `git revert <本任务的 4 个 commit>`（后端 + 前端 + i18n + docs）
2. 跑反向 SQL（保存在 `scripts/rollback-202605191058.sql` —— **本任务未交付该脚本**，需用户回滚时手写或参照 03-design.md 第十节）：

```sql
ALTER TABLE generation_runs DROP CONSTRAINT fk_generation_runs_diagram_set;
ALTER TABLE generation_runs DROP CONSTRAINT fk_generation_runs_diagram_set_version;
ALTER TABLE generation_runs RENAME COLUMN diagram_set_id TO template_id;
ALTER TABLE generation_runs RENAME COLUMN diagram_set_version_id TO template_version_id;
ALTER TABLE generation_runs DROP COLUMN reference_document_ids;
-- 老 FK 到 templates(id) 不重建（templates 表为空，rollback 后业务也不用）
-- card_decks 同理
```

3. 跑 `docker compose down -v && up -d` 让 seed 重跑（card_decks paper 删除 + gen-* 重新 seed）

### 已知限制

详见 04-verification.md「已知限制 / 风险」一节。摘要：
- ParamPanel 集成未做（version.theme_config.params 未在新 UI 中暴露）
- ref docs 1500 字符 × 5 = 7500 字符的 prompt 占用，可能影响极长 goal 场景
- agent_session 表如有遗漏字段需 followup migration

## 闭环验收

### 需求是否完成

|  | 状态 |
| --- | --- |
| Studio + agent run 完全切走 `api.templates.*` | ✅ 0 引用（grep `api.templates` 在两个 page 都已消失） |
| 数据层完全切到 `diagram_sets` + `documents` | ✅ generation_runs / card_decks 表迁移完成，FK 重建 |
| paper 卡上线 + gen-* 下线 | ✅ card_decks 表实测验证 |
| D3：documents 作为参考资料 prompt context | ✅ runtime + DTO + service + agent + 前端全链贯通 |
| 整库 go build + 主要包 go test 通过 | ✅ |
| docker compose build server + frontend | ✅ |
| 顶部图集/文档集页不回退 | ✅（CLI 验证 + URL 可达） |
| 5 份交付文档齐全 | ✅ |

### 验证证据

CLI 层：见 04-verification.md。
浏览器症状级：**等用户实际操作**，本闭环结论不写「可发布」。

### 遗留问题

1. **真实生成端到端未在 CLI 内验证**：需要用户在浏览器跑 paper 卡 + 提供 DeepSeek 凭证 + 看 artifact 内容里是否真的引用了 reference documents（D3 模型的成立证据）
2. **回滚脚本未单独交付**：03-design 列了 SQL，但没作为独立 `scripts/rollback-*.sql` 文件提交。如果生产部署需要应急回滚，建议先把它落盘
3. **M7 物理下线（templates 表 + pkg/api/template）**：依赖本任务的浏览器症状级验证通过后再做
4. **Studio 工作台彻底下线**：等 paper 卡稳定后独立任务下线 Studio 入口（top-navbar + sidebar 入口仍指向 /codesets/[id]/studio）

### 上线建议

**条件可发布**：
- ✅ 代码就绪
- ✅ 编译就绪
- ⏳ 浏览器症状级验证 **未完成**
- ⏳ 真实 LLM 生成的 D3 ref docs 注入证据 **未取得**

按 CLAUDE.md「调试纪律」要求，05-delivery 当前状态为「**代码已就绪，等待症状级验证**」。

灰度：dev → staging → 用户浏览器验证 → 再上 prod。

### 后续待办

- [ ] 用户浏览器进入 `/codesets/<id>/studio`，确认下拉框填充 143 个图集 + 20 个文档
- [ ] 用户配置 DeepSeek 凭证后，跑一次 paper 卡，看 artifact markdown 里是否真的引用了所选 ref docs（截图 + meta 字段都要看 `reference_document_count > 0`）
- [ ] 用户验证通过后，独立任务 M7：物理下线 templates / extraction / doclink 包 + 相关 DB 表
- [ ] paper 卡 prompt 质量观察 1-2 周后，必要时调优 instruction_prompt
- [ ] （可选）独立任务：在 chat / QA 里通过 slash command 调用 paper 卡，进一步统一生成入口

## 提交建议

按 milestone 拆 commit，已落：

- `feat(generation): templates → diagram-sets 后端全链路替换 + paper 卡上线` （M1-M5 + M3.5 + 02/03-current/design docs，48f41d1 之后已 push）
- `feat(generation-ui): Studio + agent paper 卡 D3 参考文档 UI` （M6-M8，本 commit 待落）
- `docs(generation): 04/05/commands 闭环` （M10，本 commit 待落）
