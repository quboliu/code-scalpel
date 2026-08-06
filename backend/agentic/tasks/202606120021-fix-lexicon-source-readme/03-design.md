# 方案设计：源码 README/docs 作为项目级候选源

## 候选方案

| 方案 | 内容 | 优点 | 风险 | 结论 |
| --- | --- | --- | --- | --- |
| A | 在 `pkg/lexicon` 直接打开 source.zip/S3 | 改动局部 | 重复 files service 逻辑，缓存/路径规则分叉 | 不采用 |
| B | 给 `Extractor` 注入源码文件 provider，复用 `GetTreeFlat/GetContentByProjectID` | 与 agent 工具同源，worker 装配直接 | 需要扩展构造函数 | 采用 |
| C | 分析完成时把源码 README 同步到 Space | 后续读取简单 | 改变资产语义，可能污染 Space | 不采用 |

## 最终方案

1. 在 `pkg/lexicon` 定义窄接口 `SourceFileProvider`，包含：
   - `ListProjectFiles(ctx, projectID string) ([]SourceFileEntry, int, int, error)`
   - `GetContentByProjectID(ctx, projectID, filePath string) (string, error)`
2. `Extractor` 增加可选 `sourceFiles SourceFileProvider`，并提供 `WithSourceFileProvider` 链式方法；`Engine` 增加同名方法，把 provider 传给 extractor。
3. 源码文档采集规则：
   - 根 `README.md`（大小写不敏感，仅仓库根）。
   - `docs/` 顶层 `*.md`（不递归子目录）。
   - 文件数量上限：根 README 1 个 + docs 顶层最多固定少量。
   - 单文件内容按字节截断到固定上限。
4. 保留 Space 文档查询，但把函数语义改成 Space 补充源；继续过滤 `artifacts/`、`generated/system`、`profile_role` 非空。
5. evidence.source：
   - 源码 README/docs：`source_readme`
   - Space 人写文档：`space_doc`
6. worker 装配：
   - 在 `cmd/worker/main.go` 的 `buildArtifactHandlers` 中创建 `files.NewService(db, s3)`。
   - 调用 `lexiconEngine.WithSourceFileProvider(...)` 注入 adapter。

## 实施切片

| 切片 | 内容 | 验证 |
| --- | --- | --- |
| S1 | 单测先覆盖源码 README、docs 顶层和上限、artifacts 过滤 evidence.source | 聚焦 `go test ./pkg/lexicon` |
| S2 | `Extractor` 注入源码 provider 与采集逻辑 | 聚焦测试过 |
| S3 | worker 装配 files service adapter | `go build ./...` |
| S4 | 全量验证与报告 | `GOCACHE=/tmp/... go build ./... && go test ./...` |

## 兼容性

- `NewEngine` 原签名保留，既有调用不破坏。
- `NewExtractor` 原签名保留，既有单测和代码可继续使用；新能力通过 `WithSourceFileProvider` 启用。
- Space 旧逻辑保留为补充源，只改 evidence.source 字面值；normalizer 只要求证据能与候选锚定，不依赖旧 `readme` source 名称。

## 回滚方案

回滚本任务改动即可恢复只读 Space README 的旧行为；无 schema 或数据迁移。

## 验证方案

- `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon`
- `GOCACHE=/tmp/code-scalpel-go-cache go build ./...`
- `GOCACHE=/tmp/code-scalpel-go-cache go test ./...`
- 写 `/tmp/m2-fix5-report.md`，记录代码改动与一手验证结果。
