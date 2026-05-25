# 03 方案设计 — templates → diagram-sets / docs 等价替换

## 文档信息

- Task ID: 202605191058-migrate-templates-api-to-diagramsets-and-doccollections
- 日期: 2026-05-19
- 决策结论速记: document 路径采用 **D3 方案**（documents 作为「参考资料 context」）

## 候选方案对比

### 方案 X1: Adapter 模式（保留 ExecutionData.Template，加 Adapter 把 DiagramSet 适配过去）

- **机制**：写一个 `DiagramSetAdapter` 把 DiagramSet 转成 models.Template 内存对象（fake template），保持运行时类型不变
- **优点**：runtime 改动小
- **缺点**：fake template 是真正的反模式——制造了一个虚假的内存对象，所有日志、追踪、错误信息里都会显示 "template_id=xxx" 但其实是 diagram_set_id；增加心智复杂度
- **结论**：**否决**

### 方案 X2: 直接替换（全部改成 DiagramSet/Version）

- **机制**：`ExecutionData.Template` → `ExecutionData.DiagramSet`、`Version` → `DiagramSetVersion`，所有引用方一并改
- **优点**：诚实直接，类型清晰
- **缺点**：未来如果再加 document 作为 source kind，又要改一次
- **结论**：合适。考虑到 document 走 D3 方案作为"参考资料"而非"source 模板"，未来不会有 document source kind，X2 足够

### 方案 X3: Source 接口抽象（X2 升级版）

- **机制**：定义 `generation.Source` interface（含 `GetKind() string` / `GetEngine() string` / `GetSlug() string`）+ `generation.SourceVersion` interface（含 `GetTemplateBody() string` / `GetSystemPrompt() string` 等），DiagramSet / DiagramSetVersion 实现这两个接口
- **优点**：未来可扩展（如果真要加 paper / spec 等新 source kind）
- **缺点**：当前只一种实现，过度设计
- **结论**：**否决**，YAGNI

### 最终方案：X2 直接替换

理由：
1. 老 `templates(kind='diagram')` ≡ 新 `diagram_sets`，字段几乎对齐，1:1 替换无歧义
2. 老 `templates(kind='document')` 在 D3 决议下不再作为生成 source，document 改成"附加上下文"，**不需要 source 抽象**
3. 等价替换的语义就是「换名字、换数据源、行为不变」，X2 最忠实

## 最终方案细化

### 一、数据 model 层

#### 1.1 `internal/models/generation_run.go`

```go
type GenerationRun struct {
    ID                uuid.UUID          `gorm:"..." json:"id"`
    ProjectID         uuid.UUID          `json:"project_id"`
    RequestedBy       uuid.UUID          `json:"requested_by"`
    Mode              string             `json:"mode"`
    TargetKind        string             `json:"target_kind"`
    Status            string             `json:"status"`

    // 改这两个字段：
    DiagramSetID        uuid.UUID          `gorm:"type:uuid;not null;column:diagram_set_id" json:"diagram_set_id"`
    DiagramSet          DiagramSet         `gorm:"foreignKey:DiagramSetID" json:"-"`
    DiagramSetVersionID uuid.UUID          `gorm:"type:uuid;not null;column:diagram_set_version_id" json:"diagram_set_version_id"`
    DiagramSetVersion   DiagramSetVersion  `gorm:"foreignKey:DiagramSetVersionID" json:"-"`

    // 新增 D3 字段：
    ReferenceDocumentIDs string             `gorm:"type:jsonb;not null;default:'[]';column:reference_document_ids" json:"reference_document_ids"`

    // 其他字段保持不变
    SourceJobID       *uuid.UUID         `json:"source_job_id,omitempty"`
    SourceFingerprint string             `json:"source_fingerprint"`
    ...
}
```

`ReferenceDocumentIDs` 存 jsonb `["<doc-id-1>", "<doc-id-2>", ...]`，最多 N 个（建议 N=5，预防 prompt 超长）。

#### 1.2 `internal/models/card_deck.go`

`template_id` 改成 `diagram_set_id`，nullable 不变。本来就是死字段，改完依然死字段——但保持类型一致便于未来 `gen-diagram` 卡组预绑定某个默认图集。

```go
type CardDeck struct {
    ...
    DiagramSetID        *uuid.UUID `gorm:"type:uuid;column:diagram_set_id" json:"diagram_set_id,omitempty"`
    DiagramSetVersionID *uuid.UUID `gorm:"type:uuid;column:diagram_set_version_id" json:"diagram_set_version_id,omitempty"`
    ...
}
```

#### 1.3 不动的 model

- `Template` / `TemplateVersion` / `CodesetTemplate` / `TemplateExtraction` / 老 `DocumentLink`：**保留**，本任务不删（M7 物理下线在另外的任务）
- `DiagramSet` / `DiagramSetVersion` / `Document` / `DocumentCollection`：**保留**，本任务的新数据源

### 二、DB 迁移

由于 `generation_runs` 0 行、`card_decks.template_id` 全 NULL，直接 ALTER 即可。

#### 2.1 迁移 SQL（写在 `internal/bootstrap/migrate_template_to_diagramset_columns.go`）

```sql
-- generation_runs: rename + FK 重建
ALTER TABLE generation_runs DROP CONSTRAINT IF EXISTS fk_generation_runs_template;
ALTER TABLE generation_runs DROP CONSTRAINT IF EXISTS fk_generation_runs_template_version;
ALTER TABLE generation_runs RENAME COLUMN template_id TO diagram_set_id;
ALTER TABLE generation_runs RENAME COLUMN template_version_id TO diagram_set_version_id;
ALTER TABLE generation_runs ADD CONSTRAINT fk_generation_runs_diagram_set
    FOREIGN KEY (diagram_set_id) REFERENCES diagram_sets(id);
ALTER TABLE generation_runs ADD CONSTRAINT fk_generation_runs_diagram_set_version
    FOREIGN KEY (diagram_set_version_id) REFERENCES diagram_set_versions(id);
ALTER TABLE generation_runs ADD COLUMN IF NOT EXISTS reference_document_ids jsonb NOT NULL DEFAULT '[]';

-- card_decks: 同上
ALTER TABLE card_decks DROP CONSTRAINT IF EXISTS fk_card_decks_template;
ALTER TABLE card_decks RENAME COLUMN template_id TO diagram_set_id;
ALTER TABLE card_decks RENAME COLUMN template_version_id TO diagram_set_version_id;
ALTER TABLE card_decks ADD CONSTRAINT fk_card_decks_diagram_set
    FOREIGN KEY (diagram_set_id) REFERENCES diagram_sets(id);
```

放在 `cmd/server/main.go` AutoMigrate **之前**执行，确保 GORM 看到的是新 schema。idempotent：用 `IF EXISTS` + `IF NOT EXISTS` 修饰，多次启动不出错。

#### 2.2 兼容性窗口

由于内部测试项目，**无兼容窗口**：迁移即生效，不保留双列。

### 三、`pkg/generation` 运行时改造

#### 3.1 `exports.go` 改造（暴露给 agent 的 API 签名）

```go
// 旧
func LoadExecutionDataFromDB(
    ctx context.Context, db *gorm.DB,
    projectID, templateID, templateVersionID, sourceJobID uuid.UUID,
) (*ExecutionData, error)

// 新
func LoadExecutionDataFromDB(
    ctx context.Context, db *gorm.DB,
    projectID, diagramSetID, diagramSetVersionID, sourceJobID uuid.UUID,
    referenceDocumentIDs []uuid.UUID,  // D3
) (*ExecutionData, error)
```

#### 3.2 `ExecutionData` 结构改造

```go
// 旧
type ExecutionData struct {
    Project   models.Project
    Template  models.Template
    Version   models.TemplateVersion
    Run       models.GenerationRun
    SourceJob models.Job
}

// 新
type ExecutionData struct {
    Project            models.Project
    DiagramSet         models.DiagramSet         // 取代 Template
    Version            models.DiagramSetVersion  // 取代 TemplateVersion
    Run                models.GenerationRun
    SourceJob          models.Job
    ReferenceDocuments []models.Document         // D3 附加上下文
}
```

#### 3.3 `prompt.go` / `renderer.go` / `orchestrator.go` 字段引用替换

```go
// 旧
execData.Template.Kind       → "diagram"（DiagramSet 隐含 kind=diagram）
execData.Template.Engine     → execData.DiagramSet.Engine
execData.Template.Name       → execData.DiagramSet.Name
execData.Version.TemplateBody → execData.Version.TemplateBody（字段名同）
execData.Version.SystemPrompt → execData.Version.SystemPrompt
execData.Version.InstructionPrompt → execData.Version.InstructionPrompt
execData.Version.ContentSchema → execData.Version.ContentSchema
execData.Version.ThemeConfig → execData.Version.ThemeConfig
```

DiagramSetVersion 字段名跟 TemplateVersion 100% 对齐，所以 `.Version.XXX` 引用**不用改**。只有 `.Template.XXX` → `.DiagramSet.XXX` 改名，且 `Kind` 字段在 DiagramSet 不存在，所有读 Kind 的地方硬编码为 `"diagram"`（或加 const）。

#### 3.4 D3 ReferenceDocuments 注入 prompt

```go
// prompt.go BuildDeepSeekPrompts 附加段落
if len(execData.ReferenceDocuments) > 0 {
    userPrompt += "\n\n## 参考文档\n\n"
    for i, doc := range execData.ReferenceDocuments {
        userPrompt += fmt.Sprintf("### 参考 %d: %s\n\n%s\n\n", i+1, doc.Title, truncate(doc.Markdown, 1500))
    }
}
```

- 截断 1500 字符/文档预防 prompt 爆炸
- 最多 5 个文档（前端限制 + 后端二次校验）

### 四、`pkg/api/generation` 改造

#### 4.1 `dto.go`

```go
type CreateGenerationRunRequest struct {
    Mode                 string   `json:"mode"`
    TargetKind           string   `json:"target_kind"`
    DiagramSetID         string   `json:"diagram_set_id"`           // was template_id
    DiagramSetVersionID  string   `json:"diagram_set_version_id"`   // was template_version_id
    ReferenceDocumentIDs []string `json:"reference_document_ids,omitempty"`  // D3 新增
    SourceJobID          string   `json:"source_job_id"`
    OutputLanguage       string   `json:"output_language"`
    RequestConfig        json.RawMessage `json:"request_config"`
    ModelProvider        string   `json:"model_provider"`
    ModelName            string   `json:"model_name"`
}
```

#### 4.2 `service.go` 错误码

```go
ErrGenerationDiagramSetNotFound          = errors.New("diagram set not found")
ErrGenerationDiagramSetVersionNotFound   = errors.New("diagram set version not found")
ErrGenerationDiagramSetVersionMismatch   = errors.New("diagram set version does not belong to diagram set")
ErrGenerationReferenceDocumentNotFound   = errors.New("reference document not found")
ErrGenerationTooManyReferenceDocuments   = errors.New("too many reference documents (max 5)")
```

#### 4.3 `service.go` CreateRun 校验流

```go
// 旧
templateID, err := uuid.Parse(req.TemplateID)
template, err := s.findVisibleTemplate(templateID, userID)
templateVersionID, err := uuid.Parse(req.TemplateVersionID)
templateVersion, err := s.findTemplateVersion(templateVersionID)
if templateVersion.TemplateID != template.ID { ... }

// 新
diagramSetID, err := uuid.Parse(req.DiagramSetID)
diagramSet, err := s.findVisibleDiagramSet(diagramSetID, userID)
versionID, err := uuid.Parse(req.DiagramSetVersionID)
version, err := s.findDiagramSetVersion(versionID)
if version.DiagramSetID != diagramSet.ID { ... }

// 校验 D3 reference documents
refIDs := parseUUIDs(req.ReferenceDocumentIDs)
if len(refIDs) > 5 { return ErrGenerationTooManyReferenceDocuments }
docs, err := s.findDocuments(refIDs, userID)
if len(docs) != len(refIDs) { return ErrGenerationReferenceDocumentNotFound }
```

#### 4.4 `findVisibleDiagramSet` 实现

```go
func (s *Service) findVisibleDiagramSet(id, userID uuid.UUID) (*models.DiagramSet, error) {
    var ds models.DiagramSet
    err := s.db.Where("id = ?", id).First(&ds).Error
    if errors.Is(err, gorm.ErrRecordNotFound) {
        return nil, ErrGenerationDiagramSetNotFound
    }
    if err != nil { return nil, err }
    // builtin 任何用户可见、user 自己的可见、其他场景再补
    if ds.SourceKind == models.DiagramSourceBuiltin { return &ds, nil }
    if ds.OwnerID != nil && *ds.OwnerID == userID { return &ds, nil }
    return nil, ErrGenerationDiagramSetNotFound
}
```

### 五、`pkg/agent` 改造

#### 5.1 `engine.go executeCardStrategy`

```go
// 旧 vars
vars["template_id"] = deck.TemplateID.String()
vars["template_version_id"] = deck.TemplateVersionID.String()

// 新
vars["diagram_set_id"] = deck.DiagramSetID.String()
vars["diagram_set_version_id"] = deck.DiagramSetVersionID.String()
```

#### 5.2 `generation_tools.go`

工具名 `generate_with_template` → 保留名字（agent 卡组 ArgsTemplate 里用这个名字，改了会断老卡）。但参数语义变：

```go
{Name: "diagram_set_id", Type: "string", Required: true, Description: "DiagramSet UUID"},
{Name: "diagram_set_version_id", Type: "string", Required: true, Description: "DiagramSet version UUID"},
{Name: "reference_document_ids", Type: "string", Required: false, Description: "Comma-separated document UUIDs for context"},
{Name: "goal", Type: "string", Required: true, Description: "Generation goal/prompt"},
{Name: "output_language", Type: "string", Required: false},
{Name: "source_job_id", Type: "string", Required: true},
```

execGenerateWithTemplate 函数体里的 templateID/versionID 变量改名 + LoadExecutionDataFromDB 新签名。

#### 5.3 `session.go:273` 修

`agentSession.TemplateID = source.TemplateID` → 改成 `agentSession.DiagramSetID = source.DiagramSetID`。AgentSession model 字段名也对应改。

### 六、`api.diagramSets.list` 新增

#### 6.1 后端：已有 `GET /diagrams`（diagramset/handler.go:31），返回 list。**前端 lib/api.ts 加 list 方法即可**

```ts
diagramSets: {
    list: (params?: { kind?: string; engine?: string; query?: string; page?: number; page_size?: number }) =>
        fetchApi<{ diagrams: DiagramSetSummary[]; total: number; page: number; page_size: number }>(
            `/diagrams${qs(params)}`
        ),
    get: ...,
    versions: ...,
    ...
}
```

类型 `DiagramSetSummary` 已经在 `useDiagramSets` hook 里用过，搬到 lib/api.ts。

### 七、前端 Studio page 改造（M6）

UI 结构保持，数据源切换：

```tsx
// 旧
const [mode, setMode] = useState<'document' | 'diagram'>('document')
const docTemplatesQuery = useQuery(['templates', 'document'], () => api.templates.list({kind:'document'}))
const diagramTemplatesQuery = useQuery(['templates', 'diagram'], () => api.templates.list({kind:'diagram'}))

// 新
const diagramSetsQuery = useQuery(['diagram-sets'], () => api.diagramSets.list({ page_size: 200 }))
const documentsQuery = useQuery(['documents-all'], () =>
    api.docCollections.list().then(async ({ collections }) => {
        const all = await Promise.all(collections.map(c => api.docCollections.listDocuments(c.id)))
        return all.flatMap(r => r.documents)
    })
)
// 不再有 mode 切换：diagram_set 是主选项，documents 是 0~5 个多选辅助选项
```

#### 7.1 D3 新 UI 元素

- **主下拉**：`选择图集模板（diagram_set）` ← 必选
- **多选区**：`参考文档（可选，最多 5 个）` ← 横排 chip + 弹窗选择器
- **预览区**：仍展示选中 diagram_set version 的 template_body 预览
- **生成按钮提交体**：

```ts
api.generation.create(projectId, {
    mode: 'diagram',
    target_kind: 'diagram',
    diagram_set_id: selectedDiagramSetId,
    diagram_set_version_id: selectedVersionId,
    reference_document_ids: selectedRefDocIds,
    output_language: outputLanguage,
    request_config: { goal, scope_notes },
})
```

#### 7.2 i18n 新 key

```ts
studio.fields.diagramSet: 'Diagram Set Template' / '图集模板'
studio.fields.referenceDocs: 'Reference Documents (optional, up to 5)' / '参考文档（可选，最多 5 个）'
studio.referenceDocsHint: 'Selected documents are attached as context to the generation prompt' / '所选文档将作为上下文附入生成 prompt'
studio.tooManyRefDocs: 'You can select up to 5 reference documents' / '最多只能选择 5 个参考文档'
```

### 八、前端 agent run page 改造（M7）

#### 8.1 `gen-diagram` 卡

镜像 Studio 的"选 diagram_set + version"逻辑。`needsTemplate` flag 改成 `needsDiagramSet`。

#### 8.2 `gen-document` 卡

按 D3 改造：

- 不再有 diagram_set 选择
- 改成"参考文档多选 + goal 输入"，告诉 LLM 生成一份新 markdown 文档
- 但是 generation runtime 现在硬绑 DiagramSet，**这里有矛盾**：documents 生成路径无 diagram_set 怎么走？

**解决**：
- 选项 A：runtime 接受 `diagram_set_id` 为 nil 的特例（document-only 模式），renderer 走 markdown-only 路径
- 选项 B：seed 一个特殊的 `general-document-prompt` diagram_set（engine='markdown'），作为 document-only 生成的默认模板
- 选项 C：本任务 `gen-document` 卡直接禁用，由 paper 卡（后续任务）统一处理

**推荐 C**：本任务范围只迁移 + D3，不解决 document 生成的产品定位。`gen-document` 卡的执行入口暂时灰掉，提示「请使用 paper 卡组（建设中）」。这与 M6 Studio 的 mode=document **不**对称——Studio 不区分卡组，只是「选图集 + 附文档」，能跑通；agent gen-document 卡是 document-only 入口，没有图集就跑不动，所以暂时禁用。

### 九、变更点清单

| # | 文件 | 改动 |
| --- | --- | --- |
| 1 | `internal/bootstrap/migrate_template_to_diagramset_columns.go` | 新建 |
| 2 | `cmd/server/main.go` | AutoMigrate 之前调上述迁移 |
| 3 | `internal/models/generation_run.go` | 改字段 + ReferenceDocumentIDs |
| 4 | `internal/models/card_deck.go` | 改字段 |
| 5 | `pkg/generation/exports.go` | LoadExecutionDataFromDB 签名 |
| 6 | `pkg/generation/execution.go` (实际叫什么?需 grep) | ExecutionData 结构 |
| 7 | `pkg/generation/prompt.go` | .Template → .DiagramSet，附加 ReferenceDocs |
| 8 | `pkg/generation/renderer.go` | .Template → .DiagramSet |
| 9 | `pkg/generation/orchestrator.go` | .Template → .DiagramSet |
| 10 | `pkg/api/generation/dto.go` | DTO 字段重命名 |
| 11 | `pkg/api/generation/service.go` | CreateRun / Retry / find* 改 |
| 12 | `pkg/agent/engine.go` | vars map 改 |
| 13 | `pkg/agent/generation_tools.go` | execGenerateWithTemplate |
| 14 | `pkg/agent/session.go:273` | AgentSession.TemplateID 改 |
| 15 | （可能）`internal/models/agent_session.go` | 字段重命名 |
| 16 | `web/app/src/lib/api.ts` | diagramSets.list + 新 types + generation.create 类型 |
| 17 | `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx` | D3 UI 改造 |
| 18 | `web/app/src/app/(dashboard)/codesets/[id]/agent/run/[slug]/page.tsx` | gen-diagram 切换 + gen-document 灰掉 |
| 19 | `web/app/src/lib/i18n.tsx` | 新 i18n key |

### 十、回滚方案

由于无存量数据，回滚 = `git revert` 该任务的所有 commit + 跑一次反向 SQL：

```sql
ALTER TABLE generation_runs DROP CONSTRAINT fk_generation_runs_diagram_set;
ALTER TABLE generation_runs DROP CONSTRAINT fk_generation_runs_diagram_set_version;
ALTER TABLE generation_runs RENAME COLUMN diagram_set_id TO template_id;
ALTER TABLE generation_runs RENAME COLUMN diagram_set_version_id TO template_version_id;
ALTER TABLE generation_runs DROP COLUMN reference_document_ids;
-- FK to templates(id) 重建省略
-- card_decks 同理
```

可选：M11 的最后一个 commit 提供 `scripts/migrate-rollback-202605191058.sql` 文件作为应急脚本。

### 十一、验证方案

| 验证项 | 方法 |
| --- | --- |
| Go build | `go build ./...` |
| Go test | `go test ./...`，特别关注 `pkg/api/generation` / `pkg/agent` 已有的测试 |
| AutoMigrate 幂等 | `docker compose restart server` 多次，看日志无 schema mismatch |
| DB schema | `\d generation_runs` 看新字段名 + FK |
| 顶部图集页不回退 | `http://localhost:3000/diagram-sets` 列表正常 |
| 顶部文档集页不回退 | `http://localhost:3000/doc-collections` 列表正常 |
| Studio mode='diagram' 跑通 | 浏览器选 set + version + goal → 生成 → 看到 artifact |
| Studio D3 ref docs 生效 | 选 1~3 个 document → 生成 → LLM 输出里能看到引用文档内容（或日志里看到 prompt 包含） |
| agent run gen-diagram 跑通 | SSE 流式拉到 step_complete + session_done success |
| agent run gen-document 灰掉 | 进入页面看到「使用 paper 卡组」提示，生成按钮禁用 |

### 十二、兼容性影响

| 维度 | 影响 |
| --- | --- |
| API 调用方 | `api.generation.create` 请求体字段名变（template_id → diagram_set_id）。仅 Studio + agent run 两处使用，本任务内同步改 |
| DB schema | 列名变。0 行存量数据，不破坏任何东西 |
| OpenAPI / swagger | 暂无（项目当前未维护） |
| Worker 协议 | generation_worker 异步处理 GenerationRun，model 字段名变，需要同步更新（M5 验证） |

### 十三、paper 卡组上线（本任务一并完成）

用户决策：本任务**趁势把 paper 卡做出来**，由 paper 卡统一替代老的 gen-diagram + gen-document 两个卡组。

#### 13.1 paper 卡定义（seed 到 card_decks 表）

```yaml
slug: paper
name: Paper 生成（图集模板 + 参考文档）
description: 选择一个图集模板作为生成骨架，可选附加 0~5 个参考文档作为上下文，生成统一的 paper 产物（图 / 文档 / 混合）
category: generation
execution_mode: strategy
visibility: system
status: active
allowed_tools: ["load_graph_insights", "retrieve_evidence", "generate_with_template", "persist_artifact"]
output_format: markdown_report
steps:
  - tool_name: load_graph_insights
    description: 加载项目分析洞察快照
    args_template: '{"project_id":"{{project_id}}","source_job_id":"{{source_job_id}}"}'
  - tool_name: retrieve_evidence
    description: 提取代码证据片段
    args_template: '{"project_id":"{{project_id}}","source_job_id":"{{source_job_id}}","max_files":4}'
  - tool_name: generate_with_template
    description: 用图集模板 + 证据 + 参考文档生成产物
    args_template: '{"project_id":"{{project_id}}","diagram_set_id":"{{diagram_set_id}}","diagram_set_version_id":"{{diagram_set_version_id}}","reference_document_ids":"{{reference_document_ids}}","goal":"{{goal}}","output_language":"{{output_language}}","source_job_id":"{{source_job_id}}"}'
  - tool_name: persist_artifact
    description: 保存产物到 artifacts 表
    args_template: '{"session_id":"{{session_id}}","project_id":"{{project_id}}"}'
```

注意：`args_template` 里的 `{{diagram_set_id}}` / `{{reference_document_ids}}` 占位符由 `executeCardStrategy` 中的 vars map 注入，需要 engine.go 同步支持 `reference_document_ids` 这个新变量。

#### 13.2 删除 gen-diagram + gen-document 两个卡组

```sql
DELETE FROM card_decks WHERE slug IN ('gen-diagram', 'gen-document');
```

放在 `internal/bootstrap/seed_card_decks.go`（或类似启动 seed 文件）里：先 DELETE 老两个，再 INSERT paper。

#### 13.3 agent run page 适配

`agent/run/[slug]/page.tsx` 现已根据 `deck.category === 'generation'` 决定 `needsTemplate`。改造后：
- 不再硬编码 `gen-diagram` / `gen-document` slug
- `needsTemplate` → `needsDiagramSet`，根据 `deck.category === 'generation'` 决定
- 多选 `reference_document_ids` UI 在 `needsDiagramSet` 为真时一并出现
- 提交时把 reference_document_ids 走 `options` 字典传给 `agent.runCard`

agent 后端 engine.go 在 vars map 注入：
```go
if refIDs, ok := options["reference_document_ids"]; ok {
    vars["reference_document_ids"] = refIDs  // 逗号分隔字符串
}
```

generation_tools.go execGenerateWithTemplate 解析 `reference_document_ids` 字段（comma-separated UUID list）→ 转为 `[]uuid.UUID` → 传给 `LoadExecutionDataFromDB`。

#### 13.4 任务范围调整

新增 milestone：

- **M3.5 后端：seed paper 卡组 + 删 gen-diagram/gen-document**
  - 新文件 `internal/bootstrap/seed_paper_card_deck.go`
  - cmd/server/main.go 调用
  - 数据迁移（删老 2 卡，加 paper 1 卡）

- **M7 前端**：agent run page 适配 paper 卡（而非"gen-document 灰掉"）

- **M9 端到端验证**：直接走 paper 卡，浏览器 `/codesets/[id]/agent/run/paper`

### 十四、未覆盖项（明确告知用户）

- **M7 物理下线**（删 templates 表 + pkg/api/template）：依赖本任务收口后再做
- **document 编辑界面的 prompt 化扩展**：D3 决议为「不做」，doc-collection 维持知识库定位
- **Studio 工作台何时彻底下线**：本任务保留 Studio 入口（仍用新 API），等用户验证 paper 卡能完全替代 Studio 后，独立任务下线
