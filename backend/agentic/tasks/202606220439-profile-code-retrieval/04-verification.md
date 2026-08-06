# 04 验证

## 一、单元 + 构建（已完成）

- `codecontext_test.go`：buildSeedQueries（top 热点函数/包/复杂度，去重+上限+QualifiedName 回退）、buildProfilePrompt（有/无源码节）、retrieveSourceContext nil-provider fail-open。
- `go vet ./pkg/artifact/`（Sprintf 参数匹配）、`go test ./pkg/artifact/` 全绿、`go build ./...` 全仓 OK。
- `go build ./cmd/worker/...` + vet OK（适配器接线）。

## 二、症状级 live 验证（已完成）

部署：`docker compose build worker` ×2（第二次含 sandbox 路径还原修复）→ recreate worker + generation-worker。
重生成 dogfood profile → 新 run `306f9bd7` **succeeded**。

### code_context meta（本切片新增字段）

`{"enabled": true, "retrieved": true, "seed_query_count": 6, "chars": 5594}` —— 派生 6 个 seed 查询、检索装配 5594 字符真实源码上下文。

### 产物内容证据（run 写的 item d4f2ffba 最新 revision）

- **4 个 `​```go` 真实源码块**；`/tmp/job-` 泄漏路径 **0**（sandbox 还原生效）。
- **7 处 `file:line` 引用，全为干净相对路径**：`pkg/analyzer/treesitter/rust.go:33-57`、`pkg/analyzer/golang/analyzer.go:56-58`、`pkg/analyzer/typescript/analyzer.go:57-98`、`pkg/agent/orchestrator.go:87-140` 等。
- 代码块为**真实源码**，例：
  ```go
  // pkg/analyzer/treesitter/rust.go:33-57
  func (a *RustAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
      files, err := WalkFiles(rootDir, a.extensions)
      ...
  }
  ```
- seed-query-from-hotspots 生效：热点函数 "Analyze" 检索回 `RustAnalyzer.Analyze` 真实实现。
- 注：原始 assembler 的 `## 相关代码实体` 头未原样出现——LLM 把源码**融入自身章节叙述**并嵌代码块（更佳，非生硬粘贴）。

## 三、排查记录

- profile rerun 每次创建**新 run id**（非复用 984805d5）；初次按硬编码旧 id 轮询/查 meta 误判"未执行/无 meta"。改按 project+track 取最新 run（`306f9bd7`，has code_context）后坐实。
- go reseed 抬升了 analysisVersion → profile 路径变化 → 写到新 item d4f2ffba（旧 item 59039bfd 内容自然滞留）。

## 四、结论

profile 写作链路已**真实读取源码**：seed 查询（图谱热点派生）→ HybridRetriever 检索 → ContextAssembler 装配真实片段 → 注入 prompt → LLM 引用 `file:line`（干净相对路径）+ 嵌真实代码。理解性/丰富度对标 zread/codewiki 的核心能力已接通。embedding 不可用时降级全文+图邻居仍可读源码（本次即依赖全文匹配热点名）。
