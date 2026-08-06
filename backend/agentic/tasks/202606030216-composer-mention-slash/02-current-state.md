# 02 现状分析

task: 202606030216-composer-mention-slash

基于只读 recon（Explore agent，2026-06-03）。所有签名引自真实代码。

## 前端聊天 composer 现状

| Composer | 文件 | 输入类型 | @ | / |
| --- | --- | --- | --- | --- |
| Cody（全局） | `components/advisor/chat-input.tsx` | 纯 textarea，`onSend(message:string)` | ✗ | ✗ |
| draw | `app/(dashboard)/workbench/draw/components/chat/MentionInput.tsx` | textarea + @ 浮层 | ✓（裸 token） | ✗ |
| doc | `components/doc-workbench/DocAiRail.tsx` + `DocContextTray.tsx` | textarea + 结构化 context | 结构化 chip | ✗ |
| code-agent | `app/(dashboard)/codesets/[id]/agent/page.tsx` | 壳，composer 几未建 | ✗ | ✗ |

### draw MentionInput（最成熟，作泛化源）
- Props：`{value, onChange, onSubmit, placeholder?, activeProjectId?, disabled?}`（MentionInput.tsx:8-16）。
- 支持 kind：`'project' | 'symbol' | 'file' | 'diagram'`。
- token 格式：`@${cand.kind}:${cand.value}`（行 98），插入带尾空格。
- `@` 检测：caret 处 `@`，遇 `[\s,，。;；]` 或已含 `:` 终止（行 56-82）。
- 键盘：↑↓ 循环、Esc 关、Enter/Tab 选、无浮层时 Enter 提交（行 112-142）。
- 候选 `useMentionCandidates.ts`：debounce 200ms；`diagram`→`GET /diagrams?q=&page_size=8`→`{items:[{id,name,engine}]}`；`project`→`GET /projects?q=&page_size=8`；`symbol`/`file` 为硬编码 stub。
- `MentionCandidate = {kind, value, label, sub?}`（types.ts:17-24）。

### draw 发送负载
- `AIChat.doSubmit` → `send({text, engine, source, paradigmVersionId})`（AIChat.tsx:105-116）。
- `SubmitPayload = {text, engine, source, attachments?: Attachment[], paradigmVersionId?, diagramSetId?}`（types.ts:75-90）——**`attachments?` 字段已存在但未用**。
- `Attachment` 当前仅 `text|file|image`（types.ts:26-30），**非**资源引用语义。

### doc Context attachment（已结构化，作复用样板）
- `DocContextValue = {projects:[{id,name}], diagramSets:[{id,name}], template:{id,name}|null}`（DocContextTray.tsx:19-23）。
- 拉取：`api.projects.list({include_public:true})` + `api.docCreation.listTemplates()` + `api.diagramSets.list()`（行 67-72）。
- chip 渲染 + toggle（行 114-127）。
- `DocAiRail.onSend(goal, selection?)` 发纯文本 + 可选锚点（context 另走 `DocContextValue`）。

## 后端现状

### draw chat 请求 DTO（drawchat/dto.go:18-34）
```go
type Request struct {
    Engine            string `json:"engine" binding:"required"`
    ChartType         string `json:"chart_type,omitempty"`
    Source            string `json:"source,omitempty"`
    Message           string `json:"message" binding:"required"`
    ProjectID         string `json:"project_id,omitempty"`
    History           []Turn `json:"history,omitempty"`
    ParadigmVersionID string `json:"paradigm_version_id,omitempty"`
    DiagramSetID      string `json:"diagram_set_id,omitempty"`
}
```
- **现状无 references/attachments 字段**——`@` 走 message 文本内嵌。

### 现有 mention 解析（待迁移）
- `service.go:269-289 resolveMentions`：`drawtools.ResolveAndAppend(ctx, msg, r)` 把解析内容**追加进 message 文本**，并对每个 mention 发 `agent.tool_use`(resolve_mention) 事件。
- 正则 `drawtools/context_resolver.go:38`：`@(project|symbol|file|diagram):([^\s,，。;；]+)`。
- 当前只接了 `Diagram` resolver。

### Skill 系统
- 模型 `internal/models/skill.go:18-49`：`target_type`(codeset|document|**draw**)、`namespace`(doc|common|code|draw|system)、`category`、`execution_mode`(strategy|freeform)、`allowed_tools`/`steps`/`prompt`/`config`(jsonb，draw 引擎存 `config->>'engine'`)、`visibility`(system|public|private)、`owner_id`、`status`。
- LIST：`GET /api/v1/agent/skills`（agent/handler.go:57-58 `ListSkills`）→ `{skills: Skill[]}`。**recon 未见按 target_type/namespace/engine 的查询过滤**——`/` 需要的上下文过滤可能要补。
- draw 引擎 skill 查询样例（service.go:136-152）：`target_type=draw AND config->>'engine'=? AND status=active AND visibility=system`。

### 候选 LIST 端点 + 缺口
| Kind | 端点 | `q` 搜索 | owner-scope |
| --- | --- | --- | --- |
| codeset/project | `GET /projects`（page/page_size/include_public） | **✗ 缺**（前端已传 q 但后端忽略） | 默认我的 + include_public |
| 图集/diagram | `GET /diagrams?q=&engine=&scope=` | ✓ | 有 scope |
| 写作范式/template | `GET /doc-creation/templates` | **✗ 缺** | 我的 |
| 文档范式/paradigm | `GET /doc-creation/paradigms` | ✗ | 我的 |
| 图范式 | `GET /diagram-paradigms?engine=` | ✗（仅 engine） | 我的 |

## 结论：本任务要动的

1. **前端**：抽共享 `Composer`（从 MentionInput 泛化）+ 注册表；draw 接入；`@` 由裸 token → 结构化 `references[]`（复用/重定义 `SubmitPayload.attachments` 或新增 `references`）；托盘 chip（仿 `DocContextTray`）；两级选择器（内联浮层 + 浏览模态壳）；`/` 浮层（skill + 内置）+ 模式 chip。
2. **后端**：`drawchat.Request` 加 `references[]` + `command`；per-kind resolver（codeset 句柄、图集/文档/范式 inline）替代/包裹 text-token 路径；`/projects`、`/doc-creation/templates` 补 `q`；`/agent/skills` 补上下文过滤。
3. **缺口明确**：projects `q`、templates `q`、skills 过滤需新增；symbol/file 不在 v1。
