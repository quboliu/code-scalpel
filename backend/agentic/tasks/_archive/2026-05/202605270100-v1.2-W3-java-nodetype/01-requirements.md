# 01-需求分析：v1.2 W3 — Java NodeType 真产出

> task-id：202605270100-v1.2-W3-java-nodetype
> 上游：[W2 framework](../202605270000-v1.2-W2-analyzer-framework/) commit `36bdb12`

---

## 1. 背景

W2 完成 javajdt Analyzer 框架 + LSP client + stub Analyze（返回 empty IR）。W3 把 stub 升到**真产 NodeType**，通过 LSP `textDocument/documentSymbol` + `workspace/symbol` 请求拿到 Java 项目结构。

## 2. 目标

`JdtAnalyzer.Analyze(ctx, rootDir)` 真实现：

1. 启 jdt.ls（W2 已实施）+ Initialize（rootURI = file://rootDir）
2. 等 jdt.ls workspace ready（监听 `language/status` / `workspace/configuration` notification 或简化用 sleep + capability flag）
3. 遍历 `rootDir` 找所有 `.java` 文件（含子目录）
4. 对每个 .java 文件发 `textDocument/didOpen` + `textDocument/documentSymbol`
5. 解析 `DocumentSymbol[]` 树 → 映射到 v1.1 NodeType
6. 构造 `*irv1.AnalysisResult{ Nodes: [...], Metrics: ... }`
7. Shutdown LSP

### NodeType 覆盖目标（W3）

| NodeType | 实测预期 | 来源 |
|---|---|---|
| `PACKAGE` | ✅ | `package com.example;` 声明（每文件首 package）|
| `FILE` | ✅ | 每个 .java 文件 |
| `CLASS` | ✅ | DocumentSymbol.kind = Class (5) |
| `INTERFACE` | ✅ | kind = Interface (11) |
| `ENUM` | ✅ | kind = Enum (10) |
| `METHOD` | ✅ | kind = Method (6) |
| `FIELD` | ✅ | kind = Field (8) |
| `VARIABLE` | ⚠️ | static field？通常归 FIELD |
| `CONSTANT` | ⚠️ | static final → FIELD with `is_constant=true` props |
| `PARAMETER` | ✅ | DocumentSymbol Method children kind = Variable + parent is Method |
| `RESULT` | ⚠️ | method return type → 通过 method symbol detail 解析 |
| `TYPE_PARAM` | ⏳ | generics — W3 不强求，可推 W4 |

W3 目标：**12+ NodeType 真实产出**（CLASS / INTERFACE / ENUM / METHOD / FIELD / PARAMETER / PACKAGE / FILE 至少）。

## 3. 非目标

- 不实施 EdgeType（W4-W5 任务）
- 不实施 NodeType TYPE_PARAM / RESULT / NAMED_TYPE（推 W4）
- 不接 Worker.executeJob（W14）
- 不实施 LSP 进程池化（W14）

## 4. 输入

| 输入 |
|---|
| W2 `pkg/analyzer/javajdt/analyzer.go` Analyze stub |
| W2 `pkg/analyzer/lsp/` client |
| ADR-0006 §4.2 LSP 请求映射 |
| LSP DocumentSymbol kind enum: https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/#documentSymbol |
| `example/testdata/java-spike/Sample.java` fixture（UserService impl Repository）|

## 5. 输出

| 文件 | 内容 |
|---|---|
| `pkg/analyzer/javajdt/analyzer.go` | Analyze 改实现（不再 stub）|
| `pkg/analyzer/javajdt/symbols.go` (new) | DocumentSymbol → NodeType 映射 |
| `pkg/analyzer/javajdt/symbols_test.go` (new) | 映射单测（用 fake DocumentSymbol JSON）|
| `pkg/analyzer/javajdt/files.go` (new) | filepath.Walk Java 文件 |
| `pkg/analyzer/javajdt/analyzer_test.go` | 扩展：mock LSP 验整个 Analyze 流程 |

## 6. 约束

- LSP DocumentSymbol kind → v1.1 NodeType 映射必须**忠实** LSP spec
- `entity_id` 必须 stable（基于 file path + symbol name + line range，按 ADR-0001 §2.3 命名约定）
- 每个 Node 必须含 `id` / `type` / `name` / `properties{file_path, line_start, line_end}`
- LSP timeout 30s（避卡死）
- ctx cancellation 必须传播
- 单测**不依赖**真 jdt.ls（用 mock LSP server）

## 7. 风险

| 风险 | 缓解 |
|---|---|
| jdt.ls workspace 加载慢（首次 30s）| LSP capabilities 含 progress notification；W3 简化用 30s timeout |
| DocumentSymbol 嵌套结构复杂（class → method → param）| 递归 walk 树；测试覆盖 3 层嵌套 |
| LSP kind 映射不全（如 Constructor → ?）| 默认 Constructor 映射 METHOD；不识别的 kind log + skip |
| 大项目 .java 文件多（万级）| 并发限制（如 8 并行 documentSymbol 请求）|
| codex 双模型分歧 | 选 GPT-5.5 High（W1/W2 经验）|

## 8. 验收

- ✅ `go build ./pkg/analyzer/javajdt/...`
- ✅ `go test ./pkg/analyzer/javajdt/... -v`
- ✅ Analyze 返回非空 IR + Nodes ≥ 5（fixture `java-spike/Sample.java` 实测）
- ✅ Mock LSP 单测覆盖 7+ kind 映射
- ✅ ctx cancellation 测试（cancel mid-walk → Analyze 返回 error）
- ✅ Docker container 内 INTEGRATION=1 测试可选（W3 不强求；W6 e2e 时强求）
