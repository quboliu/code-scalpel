# 现状分析：lexicon README 候选源

## 当前实现位置

- `pkg/lexicon/engine.go`：`NewEngine(db, graph, provider, model)` 只把 DB 与 graph 传给 `NewExtractor`。
- `pkg/lexicon/extractor.go`：`Extract` 先读 graph candidates，再调用 `extractReadmeTerms` 从 `project_space_items/project_space_revisions` 中查 path/name 含 readme 的 Space 文档。
- `pkg/api/files/service.go`：已有内部免用户授权的源码读取通道：
  - `GetTreeFlat(ctx, projectIDStr)`：从项目 source.zip 构建扁平文件列表。
  - `GetContentByProjectID(ctx, projectIDStr, filePath)`：从 source.zip 读取 UTF-8 文本内容。
- `pkg/agent/tools/source_code.go` 与 `pkg/agent/tools/file_tools.go`：agent 工具已经依赖上述 files provider 读取源码内容。
- `cmd/worker/main.go`：`buildArtifactHandlers(db, cfg, neo4jClient, s3)` 已经持有 `db` 与 `s3`，可以直接装配 `files.NewService(db, s3)` 并注入 lexicon engine。

## 关键路径

```text
artifact.lexicon job
  -> cmd/worker buildArtifactHandlers
  -> artifact LexiconHandler
  -> lexicon.Engine.Build
  -> Extractor.Extract
       -> graph.ListSymbolCandidates
       -> extractReadmeTerms(当前只读 Space README)
  -> Normalizer.Normalize
  -> Store.UpsertConceptTerms
```

## 已知问题

- 当前 README 候选源绑定在 Space 表，无法读取上传源码包内的人写 `README.md` 与 `docs/*.md`。
- Space 中自产 `artifacts/` 已按 path/source_kind/profile_role 过滤，这是正确行为；但如果 Space 只有 artifacts，项目级 README 候选自然为空。
- `extractReadmeTerms` 的 evidence.source 当前为 `readme`，无法区分源码原文与 Space 文档。
- `cmd/worker` 尚未把 files service 注入 lexicon engine，worker 进程没有使用源码读取通道。

## 影响上下游

- 上游：source.zip 上传与 files service 缓存路径规则已经存在。
- 当前模块：`pkg/lexicon` 需要新增可选源码文档 provider。
- 下游：normalizer 会拿到更多 project scope candidates；导出/API 不需要改。

## 取证结论

- 最直接装配路径是在 worker 内复用 `files.NewService(db, s3)`，再通过窄 adapter 注入 `lexicon.Engine`。
- 单测可以在 `pkg/lexicon` 用 fake provider 直接模拟源码树与内容，不需要真实 S3/zip。
