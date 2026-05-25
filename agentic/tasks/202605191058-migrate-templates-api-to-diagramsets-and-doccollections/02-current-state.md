# 02 现状分析 — templates 与 diagram-sets / documents 三层耦合现状

## 文档信息

- Task ID: 202605191058-migrate-templates-api-to-diagramsets-and-doccollections
- 日期: 2026-05-19

## 数据现状（DB 真实快照）

| 表 | 行数 | 说明 |
| --- | --- | --- |
| `templates` | 0 | 老表，已清空 |
| `template_versions` | 0 | 老表，已清空 |
| `codeset_templates` | 0 | 老绑定表，已清空 |
| `codeset_diagram_sets` | 0 | 新绑定表，未有用户绑定 |
| `diagram_sets` | 143 | 新数据全在 |
| `diagram_set_versions` | 143 | 每个 set 一个默认版本 |
| `documents` | 20 | 新文档资产 |
| `document_collections` | 1 | 包含上述 20 文档 |
| `generation_runs` | 0 | 无存量生成记录 |
| `card_decks` | 7 | 7 个卡组，`template_id` 列**全 NULL** |
| `generation_artifacts` | 0 | 无存量产物 |

**关键结论**：除 `card_decks` 7 个 slug 之外，所有用户相关业务数据都是 0 行。**迁移无任何数据兼容压力**。

`card_decks` 7 行：`architecture_review` / `change_impact` / `gen-diagram` / `gen-document` / `onboarding` / `performance_audit` / `security_scan`。其中 `gen-diagram` / `gen-document` 是本任务受影响的 2 张生成卡。

## 后端代码耦合现状

`grep TemplateID|TemplateVersionID|models.Template` 命中 45 处，涉及 10 个文件，**分布在 3 层**：

### 层 1：HTTP / DTO 层（最浅）

| 文件 | 关键内容 |
| --- | --- |
| `pkg/api/generation/dto.go` | `CreateGenerationRunRequest{ TemplateID string; TemplateVersionID string }` JSON 字段 |
| `pkg/api/generation/handler.go` | 解析 JSON 调 service |
| `pkg/api/agent/handler.go` | `RunCardRequest.Options map[string]string`（template_id 走 options 字典） |

### 层 2：业务逻辑 / 工具层

| 文件 | 关键内容 |
| --- | --- |
| `pkg/api/generation/service.go:46-113` | `CreateRun` 校验流：parse template_id → findVisibleTemplate → parse version_id → findTemplateVersion → 写入 GenerationRun.TemplateID |
| `pkg/api/generation/service.go:214 / 290` | `RetryRun` / `RetrySession`（推测）也调 `findVisibleTemplate(run.TemplateID, userID)` |
| `pkg/agent/engine.go:805-855 executeCardStrategy` | 把 `deck.TemplateID.String()` 注入 vars map 供 ArgsTemplate 占位符替换 |
| `pkg/agent/generation_tools.go:189-300 execGenerateWithTemplate` | 工具签名 `template_id` + `template_version_id`，调 `generation.LoadExecutionDataFromDB(ctx, db, projectID, templateID, templateVersionID, sourceJobID)` |
| `pkg/agent/session.go:273` | `agentSession.TemplateID = source.TemplateID` 持久化关联 |

### 层 3：运行时核心（最深）

| 文件 | 关键引用 |
| --- | --- |
| `pkg/generation/prompt.go:32-38` | `execData.Template.Kind` / `.Engine` / `Version.TemplateBody` 拼 LLM prompt |
| `pkg/generation/renderer.go:144 / 213 / 291` | 同上字段引用，渲染产物 |
| `pkg/generation/orchestrator.go:93-394` | `execData.Template.Engine` / `execData.Template.Kind` 决定 deterministic vs LLM 路径 |
| `pkg/generation/exports.go` | 暴露 `LoadExecutionDataFromDB` / `ExportedBuildDeepSeekPrompts` / `ExportedBuildEvidenceBundle` 等给 agent 用 |

### 层 4：数据 model

| 文件 | 关键字段 |
| --- | --- |
| `internal/models/generation_run.go:19-22` | `TemplateID uuid.UUID NOT NULL` + `TemplateVersionID uuid.UUID NOT NULL` + Belongs-To Template / TemplateVersion |
| `internal/models/card_deck.go` | `TemplateID *uuid.UUID` nullable + Belongs-To Template |
| `internal/models/template_version.go` | 老表 model，本任务不动 |
| `internal/models/codeset_template.go` | 老表 model，本任务不动 |
| `internal/models/template_extraction.go` | 老表 model，本任务不动 |
| `internal/models/document_link.go` | 老表 model（注：与 doc-collection 的 DocumentLink 不同），本任务不动 |

### 层 5：DB schema（约束链）

`generation_runs` 关键约束：

```sql
template_id          uuid NOT NULL  FK → templates(id)
template_version_id  uuid NOT NULL  FK → template_versions(id)
```

`card_decks` 关键约束：

```sql
template_id          uuid NULLABLE  FK → templates(id)
template_version_id  uuid NULLABLE  -- 无 FK 但模型里有 nullable 字段
```

`generation_artifacts` 关键约束：

```sql
generation_run_id    uuid           FK → generation_runs(id)
```

**结论**：要让 `generation_runs.template_id` 改成 `diagram_set_id`，必须先 `DROP CONSTRAINT fk_generation_runs_template` 再 `RENAME COLUMN`，再 `ADD CONSTRAINT FK → diagram_sets(id)`。version 列同理。

## 前端代码耦合现状

### `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx` 现状

- **L43-48**: `mode: 'document' | 'diagram'` 切换 + `selectedTemplateId` + `selectedVersionId`
- **L53-66**: 并发拉取两个 `api.templates.list({kind})`，按 mode 过滤
- **L68-75**: `api.templates.versions(selectedTemplateId)` 拉版本列表
- **L128-150**: `api.generation.create({ mode, target_kind, template_id, template_version_id, output_language, request_config })` 提交
- **L152-167**: cancel / retry mutation
- **L186-466**: UI（左：配置表单；右：模板预览；底：runs / artifacts tabs）

### `web/app/src/app/(dashboard)/codesets/[id]/agent/run/[slug]/page.tsx` 现状

- **L80-94**: 与 studio 完全镜像的 `templates.list` 双拉 + version 拉取
- **L96-102**: 根据 `deckSlug` 过滤（gen-diagram → diagrams、gen-document → docs）
- **L203-214**: `api.agent.runCard({ ..., options: { template_id, template_version_id } })` 提交
- **L240-516**: UI（左：配置；右：模板预览 / 步骤预览；底：SSE 流式执行步骤 + 结果）

### `web/app/src/lib/api.ts` 现状

- **L1620 `api.templates`**: list/create/update/createVersion/versions/extractions 等老 API（仍存在但 0 数据）
- **L1704 `api.diagramSets`**: get/versions/getVersion/createVersion（**无 list**！list 写在 hook 里）
- **L1734 `api.docCollections`**: list/get/listDocuments/createDocument/listTags 等
- **L1774 `api.documents`**: get/update/delete/runExtraction
- **L1846 `api.generation`**: create/list/retry/cancel（请求体仍用 template_id 字段）
- **L1999 `api.agent`**: runCard 等（options 字典里塞 template_id）

### `web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts`

之前 fusion task 把 list 写在了这个 hook 里而不是 `api.diagramSets`，本任务要么移动到 `api.diagramSets.list`、要么直接复用 hook 的拉取逻辑。

## 调用链快照（用户在 Studio 选模板→点生成）

```
User clicks "生成" in Studio
   │
   ▼
[FE] api.generation.create({ template_id, template_version_id, mode, ... })
   │  POST /api/v1/generation/runs
   ▼
[BE] generation.Handler.CreateRun
   ▼
[BE] generation.Service.CreateRun
   ├─ parse template_id (uuid)
   ├─ findVisibleTemplate(templateID, userID)  ← 查 templates 表（0 行，必失败）
   ├─ parse template_version_id (uuid)
   ├─ findTemplateVersion(versionID)            ← 查 template_versions 表（0 行）
   ├─ 写入 GenerationRun.TemplateID = templateID
   └─ 返回 run id
   │
   ▼
[Worker] generation_worker 接到 run → 异步执行
   ├─ generation.LoadExecutionDataFromDB(ctx, db, projectID, templateID, versionID, sourceJobID)
   ├─ → execData.Template = models.Template{...}
   ├─ → execData.Version = models.TemplateVersion{...}
   ├─ generation.ExportedBuildDeepSeekPrompts(execData, ...)
   │     └─ 读 execData.Template.Engine / Kind
   ├─ LLM.Complete(...)
   ├─ generation.RenderArtifact(...)
   └─ 写 artifact
```

**沉默失败点**：`findVisibleTemplate` 查空表 → 返回 ErrGenerationTemplateNotFound → 前端 toast「template not found」，但用户的 mental model 里 templates 应该有数据。

## agent 卡组路径（用户在 agent/run/gen-diagram 选模板→点运行）

```
User clicks "运行" in agent/run/gen-diagram
   │
   ▼
[FE] api.agent.runCard({ options: { template_id, template_version_id } })
   │  POST /api/v1/agent/cards/run
   ▼
[BE] agent.Handler.RunCard
   ▼
[BE] agent.Engine.RunCard → executeCardStrategy
   ├─ vars["template_id"] = options["template_id"]
   ├─ vars["template_version_id"] = options["template_version_id"]
   ├─ for each step in strategy.Steps:
   │     args = expandTemplateVars(planned.ArgsTemplate, vars)  ← 占位符 {{template_id}} 被替换
   │     executeToolStep(...)
   └─ 其中某步调用 generation_tools.execGenerateWithTemplate
         ├─ 解析 args.template_id / args.template_version_id
         ├─ generation.LoadExecutionDataFromDB(...)
         └─ 同 Studio 路径
```

## 已知问题汇总

| ID | 问题 | 严重度 |
| --- | --- | --- |
| K1 | Studio + agent run 调老 templates API，0 数据导致下拉空 | 高 |
| K2 | `pkg/generation` 运行时硬绑 `models.Template`，导致 source 抽象缺失 | 高 |
| K3 | `generation_runs.template_id` 是 NOT NULL FK，无法保留为兼容字段 | 中 |
| K4 | `card_decks.template_id` 是死字段（7 行全 NULL），但 model 还在 | 低 |
| K5 | `api.diagramSets.list` 不存在，list 逻辑藏在 `useDiagramSets` hook | 中 |
| K6 | document 没有 prompt / version 概念，与 diagram 不对称 | 已通过 D3 方案处理（不补，改成"参考资料"） |

## 与本次需求相关的横切依赖

- `generation_artifacts`、`generation_context_items`、`generation_feedback` 三个子表都 FK 到 `generation_runs.id`，但不依赖 `template_id`，本次迁移**不动它们**
- `agent_sessions.template_id`（如果有）：需要再确认；初步从 `pkg/agent/session.go:273` 看 source.TemplateID 被持久化到 agent session，但表 schema 没贴出来——M4 阶段确认
- `pkg/api/extraction` + `pkg/api/doclink`：本任务不动，独立于 generation 链路

## 可能受影响的上下游

| 上下游 | 影响 |
| --- | --- |
| Studio runs/artifacts tab | 现在依赖 `run.template` 关联预加载；改字段名后前端类型也变 |
| 通知 / 邮件 / observability | 暂未发现引用 template_id；M5 build 阶段 grep 复检 |
| `pkg/api/observability` overview | 看 `generation: { total, active, artifacts }` 字段；不依赖 template_id |
| docker compose 各 worker | 不直接依赖 template，但起来后会调 generation runtime |
