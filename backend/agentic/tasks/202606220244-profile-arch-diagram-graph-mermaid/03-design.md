# 03 方案设计 —— 图谱确定性转 Mermaid 注入 profile

## 现状要点（已读真实代码确认）

- `ProfileHandler.Handle`（`pkg/artifact/handlers.go:335-415`）已把 `ProjectEvidence` 全量载入：
  - `evidence.Packages`（Path/Name/FileCount/TypeCount/FunctionCount）= **节点**
  - `evidence.PackageRelations`（Source/Target/Count/Kind，来自 imports 等）+ `evidence.CrossPackageCalls`（跨包调用）= **边**
  - → **切片1 无需任何新图谱查询**，证据已在手。
- 当前流程：`provider.Complete()` 拿 LLM markdown → `content` → `PublishMarkdown`。
- 仓库**没有**确定性 mermaid builder；`DiagramHandler` 是 LLM「Draw Agent」画图（幻觉风险），刻意不复用。
- 前端 `MarkdownView` 已能渲染 ```mermaid fenced block。

## 设计

### 新增纯函数（`pkg/artifact/mermaid.go`）

```
buildPackageGraphMermaid(e ProjectEvidence, opts mermaidOptions) (block string, ok bool)
```

- **节点**：取 `e.Packages`，按 Path 排序确定性；每个映射稳定 ID `p0,p1,…`（Mermaid ID 不能含 `/ . -`），label = 短名（Name 或 Path 末段）。
- **边**：合并 `PackageRelations` + `CrossPackageCalls`，按 (Source,Target) 去重、按 Count 降序；只保留两端都在节点集里的边。
- **有界**：`maxNodes`（默认 40）、`maxEdges`（默认 60）；超出按连接度/调用量截断，注 caption「已截断」。只渲染**出现在边里的节点 + 高价值包**，避免孤立节点汤。
- **fail-open**：无边 → `ok=false`（退化项目跳过，不画无边图）；无包 → `ok=false`。
- 输出 `flowchart LR`，例：
  ```
  flowchart LR
    p0["api"]
    p1["graph/neo4j"]
    p0 -->|calls 42| p1
  ```
- **纯 + 确定性**：同输入同输出，便于单测。

### 注入（`handlers.go` Handle 内，publish 前）

```
if block, ok := buildPackageGraphMermaid(evidence, defaultMermaidOptions()); ok {
    content = injectArchitectureDiagram(content, block)
}
```

`injectArchitectureDiagram(content, block)`：在首个 H1 标题行后插入一节——
```
## 架构总览（基于知识图谱）

> 下图由 Code Scalpel 知识图谱确定性生成（包依赖 / 跨包调用），非模型绘制。

<block>
```
- content 以 `# ` 开头 → 插在首行之后；否则前置。
- 不改 LLM 文字，图是确定性追加，二者并存。

### Meta

`HandlerResult.Meta` 增 `architecture_diagram: {injected, node_count, edge_count, truncated}`，便于 live 观测与回归。

## 兼容性 / 回滚

- 纯增量：失败/退化只是不注入图，profile 仍按原样生成（不破坏现有行为）。
- 回滚 = 去掉注入调用一行 + 删 `mermaid.go`。
- 无 schema / API / 前端变更（前端早已能渲染 mermaid）。

## 验证方案

- 单测 `mermaid_test.go`：确定性、ID 消毒、截断、无边/无包跳过、注入位置。
- `go build ./...` + `go test ./pkg/artifact/...`。
- 部署后 live 选健康项目看 profile 顶部出图、退化项目无图（切片1 实施任务的 04 记录）。
