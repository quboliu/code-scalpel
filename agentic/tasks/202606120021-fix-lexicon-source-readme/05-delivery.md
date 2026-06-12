# 交付总结：修复术语引擎源码 README/docs 候选源

本次已闭环修复 code-scalpel 术语引擎项目级候选源缺失问题。`pkg/lexicon` 新增可选源码文件 provider，复用既有 files service 语义读取 source.zip 文件树与内容；候选采集覆盖仓库根 `README.md` 与 `docs/` 顶层 `*.md`，并设置 docs 文件数量上限与单文件内容截断上限。Space README 逻辑保留为补充源，继续过滤 `artifacts/`、`generated/system` 和 profile 文档；evidence.source 已区分为 `source_readme` 与 `space_doc`。

## 实施内容

- `pkg/lexicon/types.go`：新增 `SourceFileProvider` / `SourceFileEntry` 窄接口。
- `pkg/lexicon/engine.go`：新增 `WithSourceFileProvider` 注入入口，保持原构造签名兼容。
- `pkg/lexicon/extractor.go`：新增源码 README/docs 采集、docs 顶层选择、数量限制、内容截断；Space 文档 evidence.source 改为 `space_doc`。
- `cmd/worker/main.go`：在 artifact handler 装配时复用 `files.NewService(db, s3)` 注入 lexicon engine。
- `pkg/lexicon/engine_test.go`：新增源码 README、docs 顶层与上限测试；保留 artifacts 过滤回归。

## 验证结果

- `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon`：通过。
- `GOCACHE=/tmp/code-scalpel-go-cache go build ./...`：通过。
- `GOCACHE=/tmp/code-scalpel-go-cache go test ./...`：通过。

## 闭环结论

任务已闭环。术语引擎现在能在 worker 进程中通过既有 source.zip 读取通道获得项目源码 README/docs 候选，不再依赖 Space 中的 README；Space 人写文档仍作为补充源，自产 artifacts 过滤保持有效。按要求未运行 git/docker，报告已写入 `/tmp/m2-fix5-report.md`。
