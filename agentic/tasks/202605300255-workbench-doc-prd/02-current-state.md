# 02 现状分析

## 文档信息

- Task ID: 202605300255-workbench-doc-prd
- 需求标题: Workbench Doc 跨项目创作工作台 PRD 与实施边界
- 日期: 2026-05-30
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- Workbench Doc 占位页: `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- Workbench Draw: `web/app/src/app/(dashboard)/workbench/draw/*`
- 项目 Space: `web/app/src/app/(dashboard)/codesets/[id]/space/*`
- Doc Collections: `web/app/src/app/(dashboard)/doc-collections/*`
- Diagram Sets: `web/app/src/app/(dashboard)/diagram-sets/*`
- Tack: `web/app/src/app/(dashboard)/tack/*`
- Agent API: `pkg/api/agent/handler.go`
- Skill 模型: `internal/models/skill.go`
- Skill seed: `internal/bootstrap/seed_skills.go`
- Document 模型: `internal/models/document.go`
- Document Collection 模型: `internal/models/document_collection.go`
- Space 模型: `internal/models/project_space.go`
- Generation 模型: `internal/models/generation_run.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要后续改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 当前 Doc 占位页 | 是，MVP 主入口 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx` | Space Live Markdown 编辑器 | 是，需抽共享 Live 编辑组件 |
| `web/app/src/app/(dashboard)/tack/skills/page.tsx` | Tack 自主式技能展示 | 是，增加 namespace 展示和过滤 |
| `web/app/src/app/(dashboard)/tack/workflows/page.tsx` | Tack 流程式技能展示 | 是，增加 namespace 展示和过滤 |
| `internal/models/document.go` | 文档资产模型 | 是，增加 current revision/fork/provenance 相关字段 |
| `internal/models/skill.go` | 统一 skill 模型 | 是，新增 namespace |
| `pkg/api/agent/handler.go` | Agent 和 skill API | 是，可能增加无项目 doc creation skill 运行入口 |
| `internal/bootstrap/seed_skills.go` | 系统 skill seed | 是，seed doc namespace skills |

## 2. 当前数据流 / 调用链

### 2.1 主链路

当前没有 Workbench Doc 主链路。相关链路如下：

```text
Doc Collections
  -> /document-collections, /documents API
  -> documents / document_collections

Space
  -> /projects/:id/space API
  -> project_space_items / project_space_revisions

Project Agent
  -> /projects/:id/agent/run
  -> agent_sessions / agent_steps
  -> project-scoped tools

Tack
  -> /agent/skills, /agent/tools, /agent/config
  -> skills / tool metadata
```

### 2.2 关键调用说明

- `agent_sessions.project_id` 允许为空，已有全局 advisor session 形态。
- 现有 `RunSkill` 是项目级入口，需要 `projectID`。
- 多数代码分析工具要求 `project_id`。
- `generation_runs` 强绑定 `project_id`，不适合直接承载跨项目创作。
- `documents` 当前没有 revision/proposal/plan 语义。

## 3. 当前实现机制

### 3.1 功能行为

- `/workbench/doc` 只显示占位卡片。
- `/doc-collections` 管理全局文档资产，支持列表、编辑、标签、AI auto-tag、抽取附件。
- `/diagram-sets` 管理图表模板/图表资产。
- `/codesets/:id/space` 管理项目内文件资产，支持 Markdown Live/Read/Split、CSV、图表、图片、版本、CAS、协同开关。
- `/tack/skills` 展示 `execution_mode=freeform` 的 skill。
- `/tack/workflows` 展示 `execution_mode=strategy` 的 skill。

### 3.2 关键逻辑

- Space Markdown Live 模式使用 Plate，把 Markdown 转 Slate value，并在变更后转换回 Markdown。
- Space 的 Markdown mode 已有 `split | live | read`，且默认倾向 Live。
- `skills` 表统一承载 strategy、freeform、document extraction、SKILL.md seed 出来的能力。
- `skills` 目前只有 `category`、`target_type`、`execution_mode`，没有 namespace。
- `documents` 当前以 `markdown` 存正文，以 `attachments` 存扩展数据，没有版本链。

### 3.3 已有保护/约束

- Space 有 `project_id + path` 唯一索引和 revision 链。
- Agent session 有 status、step、cancel、stream 基础能力。
- Skill system rows 会在 boot 时刷新，user-authored skill 不被覆盖。
- Document Collections 有 owner/visibility，但文档级协作者权限还不存在。

## 4. 已知问题

- Workbench Doc 没有功能。
- 现有 `/doc-collections` 和 `/diagram-sets` 已承担跨项目资产管理，Workbench Doc 不能重复做管理页。
- 当前生成链路偏单项目，不支持跨项目计划和多来源 provenance。
- Agent 过程透明度不足以承载用户要求的“证据、逻辑、过程”。
- 缺少文档模板版本模型。
- 缺少文档 revision/proposal 模型。
- 缺少 doc creation 专用 API 聚合层。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Workbench: 新增 Doc 创作工作台。
- Doc Collections: 承载创作草稿默认落点。
- Tack: 注册并治理 doc namespace skills。
- Space: 后续发布目标，MVP 不实现。
- Diagram Sets: 后续图表 slot 与 Draw 联动，MVP 不实现。

### 5.2 相关接口

- 已有 `/documents` 和 `/document-collections` 资产 API。
- 已有 `/agent/skills` skill API。
- 已有 `/agent/sessions/:id/steps` 和 stream。
- 未来新增 `/doc-creation` 聚合 API。

### 5.3 相关配置

- 暂无。

### 5.4 相关表结构 / 存储结构

- `documents`: 当前文档资产表。
- `document_collections`: 文档集合。
- `skills`: 统一 skill。
- `agent_sessions` / `agent_steps`: agent 执行。
- `project_space_items` / `project_space_revisions`: 项目 Space 文件和版本。
- `diagram_sets` / `diagram_set_versions`: 图表模板和资产版本。

## 6. 上下游影响

### 6.1 上游依赖

- 用户输入 prompt。
- 可选 source projects。
- 可选文档模板版本。
- 可选图表模板版本。
- 可选参考文档。
- Tack 中注册的 doc/common skill。

### 6.2 下游影响

- Doc Collections 展示创作草稿。
- Agent sessions 记录计划和生成过程。
- Document revisions 记录变更历史。
- Proposals 承载 agent 修改建议。
- 后续 Space/Diagram Sets/联网搜索会接入 provenance。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，`/workbench/doc` 只是占位。
- 主要缺口: 跨项目创作工作台、数据模型、skill namespace、doc creation API、proposal/revision。
- 后续设计重点: 先交付 MVP 最小闭环，同时保留一步到位的数据模型和安全边界。
