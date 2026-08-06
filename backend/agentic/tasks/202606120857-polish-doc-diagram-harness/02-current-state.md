# 现状分析

## ADR 结论

- ADR 0020 要求四轨 artifact 流水线，其中 lexicon 是两段式高质量管线，readme / diagram 应走统一 Harness 和默认范式。
- ADR 0016 的统一 Agent Harness 是 store-backed tool-use loop，核心在 `pkg/agent`；它适合多轮、tool-use、会话轨迹保真的 agent surface。
- ADR 0011 将文档模板定义为写作范式，正文真源是 `document_template_versions.body_markdown`。
- 图范式实体在 `diagram_templates` / `diagram_template_versions`，正文真源同样是 `body_markdown`，且带 engine 维度。

## 当前 readme 轨

入口在 `pkg/artifact/handlers.go`：

- `ReadmeHandler.Handle` 读取 `ProjectInfo`。
- 可选通过 `ProjectStructureLoader` 读取包结构，worker 当前装配为 `NewNeo4jProjectStructureLoader`。
- 直接调用 `TextGenerationProvider.Complete`。
- 发布 `artifacts/<analysis_version>/readme/project-readme.md`。

现有 grounding 写法在 `Neo4jProjectStructureLoader.LoadProjectStructure`，它复用 `neo4j.Client.ListPackages` 并只提取 package path。

问题：

- 证据只有包路径，缺少包统计、包间调用、热点等结构化事实。
- `LoadProjectStructure` 无 fail-closed 要求；空包结构仍会 prompt “未在当前结构中确认”然后继续生成。
- 不支持范式 id 注入。

## 当前 diagram 轨

入口同在 `pkg/artifact/handlers.go`：

- `DiagramHandler.Handle` 读取 `ProjectInfo`。
- 不读取图谱结构。
- 直接调用 `TextGenerationProvider.Complete` 生成 Mermaid。
- 通过 `DiagramPublisher.PublishDiagram` 登记 DiagramSet，再上传 `.mmd` 源文件。

问题：

- Diagram prompt 仅有项目名、描述、语言、来源和分析版本，容易基于项目描述猜测架构。
- 不支持图范式 id 注入。
- 零图谱证据不会失败。

## 统一 Harness 现状

ADR 0016 已落地统一 `pkg/agent` loop、tool registry、session store 和 skill 注入。artifact readme / diagram 当前不是交互式 surface，也没有需要模型动态调用 tool 的步骤；其输入可由确定性证据采集一次性构造。因此直接接入完整 Harness 需要额外创建 session、surface、tool 白名单和轨迹存储语义，成本高于本切片收益。

本切片保留现有 LLM client，但会把智能层边界收敛成明确的“证据包 + 范式 + 单次生成”，并在交付报告中说明与统一 Harness 的差距。

## 既有事实接口

可复用接口包括：

- `ListPackages`：包路径、文件数、类型数、函数数。
- `GetPackageImports`：包导入 / 被导入关系。
- `GetProjectInsights`：项目级包、函数、调用、热点、跨包调用等统计。
- `GetPackageGraph`：包节点与包间调用边。

这些均在既有 `pkg/graph/neo4j` 中，不需要新增图查询层。
