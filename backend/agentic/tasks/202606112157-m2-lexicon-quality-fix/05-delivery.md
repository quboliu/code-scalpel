# 交付总结

本任务已闭环。修复集中在 `pkg/lexicon` 的候选边界、路径规范化、归一质量门禁和落库兜底，并把拒收统计透传到 artifact meta。

## 需求分析摘要

三项缺陷均来自术语册质量边界不足：图谱候选没有项目模块边界、路径没有剥离分析沙箱、LLM 归一输出没有强制 evidence 锚点校验。

## 现状分析摘要

`Neo4jGraphReader` 会把 `Package` 等图谱节点直接转候选；Go imports 会形成 package 节点，导致 `crypto/md5`、`context` 等外部包可进入术语册。`symbolScope` 对 graph file 直接取目录，导致 `/tmp/job-.../source/...` 泄漏。Normalizer 过去允许同名回填 evidence，Store 也不拒收空 evidence。

## 设计方案摘要

采用 lexicon 消费侧收口：优先从 Space 的 go.mod 读取 root module，必要时从带项目相对 file 的图谱候选反推 root module；抽取时过滤无项目文件证据且不属于 root module 的候选；统一规范化 `scope_ref/evidence.file`；Normalizer 和 Store 双层拒收无 evidence 或无候选锚点词条；prompt 明确 `domain` 是领域分类不是来源。

## 实施内容

- 新增 `pkg/lexicon/boundary.go`，集中实现 go.mod module path 解析、图谱候选 root module fallback、沙箱路径剥离、候选边界过滤。
- 修改 `Extractor` 和 `Neo4jGraphReader`，在候选进入归一前过滤依赖/stdlib 并规范化路径。
- 修改 `Normalizer`，要求输出 evidence 非空且锚定候选集，拒收计数进入 `QualityStats`，并把 `domain=readme` 归一为领域分类。
- 修改 `Store`，落库前兜底拒收无 evidence 词条并规范化 `scope_ref/evidence.file`。
- 修改 `BuildResult`、artifact `LexiconBuildResult`、worker adapter 和 `LexiconHandler`，把 `dropped_term_count/dropped_term_reasons` 写入 `artifact_meta.lexicon_quality`。
- 强化 `pkg/lexicon/prompts/normalize_terms.md` 的候选/evidence/domain 约束。
- 增加三类单测覆盖 stdlib 过滤、路径规范化、无 evidence/无锚点拒收。

## 验证结果

- `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon/...`：通过。
- `GOCACHE=/tmp/code-scalpel-go-cache go build ./...`：通过。
- `GOCACHE=/tmp/code-scalpel-go-cache go test ./...`：通过。

## 闭环结论

代码层已阻断三类质量缺陷的进入路径，并提供 meta 计数用于后续 live 复跑审计。未执行 git/docker，未重跑 1331 条 live 数据；真实历史数据的精确下降量需下一轮 dogfooding 复跑确认。
