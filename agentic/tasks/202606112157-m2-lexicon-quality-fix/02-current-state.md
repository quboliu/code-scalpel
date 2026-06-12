# 现状分析

## 当前实现位置

- 候选抽取在 `pkg/lexicon/extractor.go`：`Extractor.Extract` 直接合并 `GraphReader.ListSymbolCandidates` 和 README token 候选。
- Neo4j 图谱读取在 `pkg/lexicon/neo4j.go`：`ListSymbolCandidates` 查询 `Package/Module/File/Function/...` 节点，只返回 `id/name/qname/file/start_line/end_line/kind`。
- 归一在 `pkg/lexicon/normalizer.go`：LLM 输出经 `parseNormalizedTerms` 解析后，只做基础 term/definition 校验；如果无 evidence 且同名候选存在，会自动回填同名候选 evidence。
- 落库在 `pkg/lexicon/store.go`：`UpsertTerms` 不校验 evidence 是否为空。
- artifact meta 在 `pkg/artifact/handlers.go` 由 `LexiconHandler` 写入 `candidate_count/bucket_count/provider/files`。

## 关键路径

1. artifact worker 调用 `lexicon.Engine.Build`。
2. `Extractor.Extract` 从图谱和 README 抽候选。
3. `Normalizer.Normalize` 分 bucket 调 LLM 归一。
4. `Store.UpsertTerms` upsert 到 `lexicon_terms`。
5. `LexiconHandler` 导出 markdown/csv 并写 `artifact_runs.artifact_meta`。

## 一手取证

- `Neo4jGraphReader.ListSymbolCandidates` 对所有 `Package` 节点开放候选；Go IR 转换器会为 imports 创建 package 节点，qualified name 如 `crypto/md5`、`context`、`github.com/...`，这些节点没有 `file` 也未标识为项目内节点，导致依赖/标准库包进入候选。
- `symbolScope(file, qname)` 在 `file` 非空时直接取 `path.Dir(file)`，没有剥离 `/tmp/job-.../source/`，所以 `scope_ref` 会泄漏临时路径。
- README 抽取在 `extractReadmeTerms` 中设置 `DomainHint: "readme"`，后续 prompt 又把 `domain` 描述为“领域或模块分类”但没有禁止来源值，存在把来源误写进 domain 的路径。
- Normalizer 只按 term 同名回填 evidence，没有检查输出 evidence 的 anchor/node/file 是否来自候选集；LLM 可以输出候选外目录或实体。

## 已知问题

- 缺少项目模块边界模型：当前 `GraphReader` 不接收或返回项目根模块，`Extractor` 也未读取 Space 中的 go.mod。
- 缺少路径规范化共用函数：graph file、scope_ref、README path、evidence file 走各自原始值。
- 缺少归一输出质量 gate：无 evidence 和无候选锚点词条会进入落库阶段。

## 上下游影响

- 上游：图谱写入和 analyzer 不需要改动，本修复在 lexicon 消费侧收口。
- 下游：术语数量会下降，但导出的术语册更聚焦项目自身符号；artifact meta 会增加拒收计数便于审计。
