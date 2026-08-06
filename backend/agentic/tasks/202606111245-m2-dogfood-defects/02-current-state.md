# 现状分析

## lexicon 缺陷链路

- `cmd/worker/main.go` 在 `buildArtifactHandlers` 中仅当 `neo4jClient != nil` 时创建 `lexicon.NewNeo4jGraphReader(neo4jClient)`。
- `pkg/lexicon.NewEngine` 把 graph 传入 `NewExtractor`。
- `pkg/lexicon.Extractor.Extract` 当前逻辑为：如果 `e.graph != nil` 才调用 `ListSymbolCandidates`；如果 `e.graph == nil`，直接跳过图候选，再尝试 README 兜底抽取。
- 当项目没有 README 候选或过滤后为空时，`Extract` 返回空 slice、nil error。
- `pkg/lexicon.Engine.Build` 对空候选继续调用 `Normalize`；normalizer 对空候选返回空 terms、0 bucket、nil error，最终轨道成功。

## lexicon 关键问题

- 图客户端未配置被解释成“没有图候选”，不是配置错误。
- 抽取阶段没有区分“图谱为空”与“图谱非空但候选查询/过滤为空”。
- `GraphReader` 当前只有 `ListSymbolCandidates`，没有项目图谱节点计数能力，无法做双保险。

## diagram / Space 缺陷链路

- 用户实测错误为 `publish diagram source file: unsupported content`。
- 错误源头定位到 `pkg/api/space.ErrUnsupportedContent = errors.New("unsupported content")`。
- `artifactSpacePublisher.UploadFile` 调用 `space.Service.UploadFile`，传入 diagram 轨生成的 file path、data、mimeType。
- `UploadFile` 先调用 `inferFileKind(cleanPath, file)`；当 kind 为 `unknown` 时直接返回 `ErrUnsupportedContent`。
- `inferFileKind` 支持 `.md`、`.csv`、`.dot/.gv`、`.drawio`、`.excalidraw`、`.d2`、图片与 `.svg`，不支持 `.mmd`。
- `uploadContentForKind` 的文本白名单同样没有 Mermaid 源码类型。

## 影响上下游

- readme 轨使用 `PublishGeneratedMarkdown` 且强制 markdown kind，不应被 `.mmd` 支持改动影响。
- diagram 轨写 diagram set 本身与写 Space source file 是两条路径；本次只修 Space 对 `.mmd` 合法文本资产的识别。
- Space list/filter 依赖 `file_kind` 字符串，新增 Mermaid kind 后可被正常展示和过滤。

## 已知约束

- 用户要求不跑 git/docker。
- 需要用单元测试构造 deterministic feedback loop，不能依赖 live 环境。
