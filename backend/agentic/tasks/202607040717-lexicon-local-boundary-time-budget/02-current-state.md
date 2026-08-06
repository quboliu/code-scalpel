# 现状分析

## 复现与证据

本轮 146 仓库验证中：

- `code_analysis` 成功 146/146。
- `artifact.lexicon` 在 `XIU2/CloudflareSpeedTest` 上 3 次失败，最终错误为 `artifact lexicon timed out after 8m0s: context deadline exceeded`。
- `artifact.profile` 失败原因是依赖 lexicon 失败。
- 手工 Neo4j 查询显示该项目图有约 6392 个实体，`ListSymbolCandidates` 等价查询会返回大量 `bytes.*`、`crypto/*`、`internal/*` 等标准库或外部符号，很多没有项目文件路径。

## 当前实现

- `pkg/lexicon/neo4j.go` 的 `ListSymbolCandidates` 读取所有 `Entity` 标签下的 Package/Module/File/Function/Method/Class/Struct 等节点，只按 `project_id` 和标签过滤，不要求 `file/path` 是项目相对路径。
- `CountProjectNodes` 统计所有图节点，用于判断“非空图却无候选”的 fail-closed 分支，这会把外部依赖节点也算入本地候选可用性。
- `ProjectTopology` 的包拓扑和依赖边读取也会从 `qualified_name/name` 推导 scope，容易把外部依赖纳入项目级拓扑。
- `Normalizer` 对每个 bucket 都可能等待默认 90 秒，bucket 数量大时会吞掉整个 8 分钟 lexicon track 超时窗口。

## 根因

根因不是 8 分钟 timeout 本身，而是 lexicon 的数据边界错误：基础产物轨读取了外部依赖宇宙，候选集膨胀后又让 LLM 归一化成为串行长尾。正确架构应当是“本地结构 baseline 必成，外部或深度语义只能异步增强”。
