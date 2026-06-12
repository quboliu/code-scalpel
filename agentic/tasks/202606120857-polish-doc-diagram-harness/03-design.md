# 方案设计

## 候选方案

### 方案 A：直接把 readme / diagram 接入完整统一 Harness

优点：最贴近 ADR 0020 文字；可保留完整 agent 轨迹。

缺点：artifact 轨是后台单发产物生成，不是交互会话；接入需要引入 session/surface/tool registry 语义，且本切片不能改变队列和登记接口，成本与风险偏高。

### 方案 B：保留现有 LLM client，补齐两段式证据采集与范式注入

优点：范围限定在 `pkg/artifact`，不改队列和登记；可快速拉平 lexicon 同级的 fail-closed 与 grounding 纪律；保留后续切到 Harness 的输入契约。

缺点：没有统一 Harness 的会话轨迹和 tool-use 审计。

## 选择

选择方案 B。本任务目标是文/表轨质量升级和范式注入，且用户限定足迹在 `pkg/artifact` 及 prompt 资源。完整 Harness 接入成本不成比例，本轮保留现有 LLM client，并在 meta / 报告中明确差距。

## 最终设计

### 证据采集

新增 artifact 内部证据模型：

- `ProjectEvidence`：项目基础信息、包摘要、包关系、热点、截断标记。
- `PackageEvidence`：基于 `ListPackages` 的包路径与计数。
- `PackageRelationEvidence`：基于包图或 imports 的包间关系。
- `HotspotEvidence`：基于 project insights 的关键包 / 函数 / 跨包调用。

新增 `ProjectEvidenceLoader` 接口，Neo4j 实现复用既有 `ListPackages`、`GetProjectInsights`、`GetPackageGraph`，不新造图查询层。测试使用 fake loader。

readme / diagram handler 都必须先调用证据 loader；若包列表为空且无其他图谱证据，直接返回错误。

### 范式注入

新增 `ParadigmLoader` 接口，按轨道加载：

- readme：`document_template_versions.body_markdown`。
- diagram：`diagram_template_versions.body_markdown`，限定 Mermaid engine。

范式 id 来源：

- 从 `ArtifactRun.ArtifactMeta` 解析可选 `template_id` / `template_version_id` / `paradigm_id` / `paradigm_version_id`，readme 与 diagram 分别识别对应字段。
- 未指定时使用内置默认范式字符串。

失败策略：

- 指定范式 id 但加载失败：fail-closed。
- 未指定范式：使用内置默认范式。

### Prompt

将 prompt 改为显式分区：

- 项目基础信息。
- 确定性图谱证据。
- 写作 / 图示范式。
- 约束：只能引用证据中出现的事实；证据不足必须写“不在当前证据中确认”。

Diagram 继续输出 Mermaid flowchart，保留 `normalizeMermaidSource`。

### 登记与兼容

- README 文件路径不变。
- DiagramSet 发布和 `.mmd` 上传路径不变。
- `HandlerResult.Meta` 仅加字段：`evidence`、`paradigm`、`harness`，不删除旧字段。
- 队列接口、job type、`artifact_runs` 状态语义不变。

## 实施切片

1. 新增证据与范式类型、formatter、meta 解析。
2. 改造 readme handler 使用证据包和范式。
3. 改造 diagram handler 使用证据包和范式。
4. 改造 Neo4j loader 与 worker 装配。
5. 增补单测覆盖 prompt、范式注入、零证据 fail-closed。
6. 运行 `go test ./pkg/artifact/...` 与 `go build ./...`。

## 回滚方案

改动集中在 handler 内部，可回退到旧 handler 构造和 prompt。数据表、队列和产物路径未变，不需要 DB 回滚。

## 验证方案

- 单测：fake evidence loader / fake paradigm loader 验证证据和范式进入 prompt；零证据报错。
- 构建：`go build ./...`。
- 包测试：`go test ./pkg/artifact/...`。
