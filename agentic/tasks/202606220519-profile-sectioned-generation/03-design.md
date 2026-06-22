# 03 方案设计 —— 分章节 composer（重构生成内核）

## 架构（best-practice，职责拆分）

新增 `pkg/artifact/profile_compose.go`：

```go
type profileInput struct {
    project         ProjectInfo
    analysisVersion string
    evidence        ProjectEvidence
    paradigm        ArtifactParadigm
    sourceContext   string // 切片2 检索源码（已含 file:line）
    archDiagram     string // 切片1 确定性 mermaid block（"" 表示无）
}

type sectionSpec struct {
    key, title   string
    instruction  string                    // 该节写什么
    evidenceOf   func(ProjectEvidence) string // 该节专属证据切片
    needsSource  bool                      // 注入检索源码
    needsDiagram bool                      // 内联架构图
}

type profileComposer struct {
    provider TextGenerationProvider
    model    string
    maxConc  int
}
func (c *profileComposer) Compose(ctx, in profileInput) (markdown string, meta map[string]any, err error)
```

`Compose`：
1. 共享精简头：项目名/语言/来源 + 全局章节大纲（让每节知道自己的位置）+ 「只写本节、勿与他节重复、引用实现标 file:line、只依据给定证据/源码」。
2. 各 `sectionSpec` 聚焦 prompt = 共享头 + `evidenceOf(evidence)` + 按需 sourceContext + 按需 archDiagram + instruction → LLM 生成该节 markdown。**有界并发**（maxConc=3，errgroup）。
3. 单节失败 → fail-open（记 meta，占位/跳过），不毁整篇。
4. 确定性装配：`# {project} — 项目深度画像` + 各节按序拼接（架构图已在架构节内）。

## 章节（映射既有 7 节契约，按节路由证据/源码/图）

| key | title | 证据切片 | 源码 | 图 |
|---|---|---|---|---|
| positioning | 项目定位与适用场景 | summary + top 包 | | |
| architecture | 架构总览 | 包拓扑 + 关系 | | ✓ |
| modules | 主要模块与结构地图 | 包 + 计数 | | |
| flows | 核心运行链路与关键入口 | 跨包调用 + 热点函数 | ✓ | |
| deepdive | 重要包/函数与调用热点 | 热点包/函数 | ✓ | |
| quality | 模块耦合、复杂度与维护风险 | coupling + complexity | | |
| reading | 新人阅读路线 | 入口 + 热点（轻） | | |
| questions | 可继续深挖的问题清单 | 缺口 | | |

## 重构与兼容

- `Handle` 改薄：加载 project/evidence/paradigm/source + 构建 archDiagram → `composer.Compose` → publish + meta。删除单轮 `buildProfilePrompt` 大 prompt 与 `injectArchitectureDiagram` 后置注入（图改由架构节内联）；`buildPackageGraphMermaid`/`buildSeedQueries`/`retrieveSourceContext`/证据 formatter 复用。
- 产物路径/item/meta 结构保持（前端大纲树按 `##` 标题解析，章节标题不变 → 契约不破）。
- meta 增 `generation: {mode: "sectioned", sections: n, failed: [...]}`，替换旧 `harness.mode=direct_completion`。
- 回滚：composer 是新文件；保留旧 buildProfilePrompt 一版以便必要时切回（或 git revert）。

## 成本/性能

N≈8 次 LLM 调用/profile（vs 1），有界并发 maxConc=3 控速率；profile 偶发生成（analysis 后），商业级质量优先，可接受。单节 token 远小于旧大 prompt，各节更聚焦。

## 验证

- 单测：evidenceOf 路由、装配顺序、单节失败 fail-open、标题契约（## 章节名）。
- `go build/vet/test ./...`。
- live：dogfood 重生成 → 全章节齐、架构图在架构节、源码在 flows/deepdive、各节聚焦、meta.generation.mode=sectioned；大纲树解析正常。
