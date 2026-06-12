# 需求分析

## 背景

dogfooding 第四轮 live 实跑生成 1331 条术语后，人工抽查发现 M2 术语册有三个质量缺陷：Go 标准库/依赖大量渗入 module 级术语、`scope_ref` 泄漏 `/tmp/job-.../source/...` 分析沙箱路径、project 级 README 归一存在无证据实体幻觉且 `domain=readme` 混淆来源与领域。

## 目标

- 候选抽取阶段按项目自身模块边界过滤图谱节点，标准库和依赖符号不进入术语册候选。
- 在抽取或写入前统一规范化路径，剥离分析沙箱前缀，稳定为项目相对路径。
- 强化归一 prompt，要求只能基于候选与 evidence 输出，不得引入候选外实体名。
- 落库前校验术语 evidence 非空且可锚定候选集，无锚点词条拒收并计数进入 meta。
- `domain` 表达领域分类，不表达来源；来源继续留在 `evidence.source`。
- 增加单测覆盖 stdlib 过滤、路径规范化、无 evidence 词条拒收。
- 执行 `GOCACHE=/tmp/... go build ./...` 与 `GOCACHE=/tmp/... go test ./...`，不跑 git/docker。
- 输出 `/tmp/m2-fix3-report.md`，包含根因取证、修复点、对 1331 条现状的预期影响量级估算。

## 非目标

- 不重跑 live dogfooding 全流程。
- 不变更数据库 schema。
- 不改动图谱写入器或 Go 分析器的节点生成策略。
- 不跑 git 命令、docker 命令或依赖隔离栈。

## 用户故事

- 作为术语册使用者，我希望 module 级术语只反映项目自身模块，避免被 `crypto/md5`、`context`、`crypto/internal/fips140/*` 等外部包淹没。
- 作为术语册审阅者，我希望 `scope_ref` 和 evidence 文件路径稳定可读，不能暴露临时分析沙箱路径。
- 作为术语册消费者，我希望 project 级词条都有真实候选/evidence 支撑，且 `domain` 是业务/工程领域分类，而不是 README 来源标签。

## 输入输出

- 输入：Neo4j 图谱候选、项目 Space 中 README 与 go.mod、LLM 归一结果。
- 输出：过滤且规范化后的候选、经证据锚点校验的 `lexicon_terms` 行、artifact meta 中的拒收计数、修复报告。

## 影响范围

- `pkg/lexicon` 候选抽取、路径规范化、归一校验、存储兜底。
- `pkg/artifact` / `cmd/worker` 透传 lexicon build meta。
- `pkg/lexicon/prompts/normalize_terms.md` prompt 约束。
- 相关单测。

## 约束

- 禁止 `t.Skip`。
- 禁止跑 git/docker。
- `GOCACHE` 必须使用 `/tmp`。
- 落盘工程文档使用新加坡中文。

## 风险

- 项目 module path 推导失败时，过严过滤可能误删项目候选；需要用 graph 文件路径保留项目内文件节点作为 fallback。
- 无 evidence 词条拒收会降低术语数量；这是质量修复的预期效果。
- 仅靠单元测试无法量化真实 1331 条的精确变化，只能基于缺陷描述和代码路径做量级估算。

## 验收

- stdlib/依赖 package 候选被过滤，项目 module 前缀候选保留。
- `/tmp/job-.../source/pkg/agent` 归一为 `pkg/agent`。
- LLM 输出无 evidence 或 evidence 锚点不在候选集时被拒收，并返回拒收计数。
- `domain` prompt 明确为领域分类，README 来源不再默认写作 domain。
- `go build ./...` 与 `go test ./...` 全量通过，且命令使用 `/tmp` 下 GOCACHE。
