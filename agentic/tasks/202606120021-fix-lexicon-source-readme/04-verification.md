# 验证记录：源码 README/docs 候选源修复

## 聚焦单测

命令：

```bash
GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon
```

结果：通过。

覆盖点：

- `TestExtractorUsesSourceReadmeCandidates`：源码根 `README.md` 中的 `ArtifactPipeline` 进入 project scope candidate，evidence.source 为 `source_readme`。
- `TestExtractorCollectsTopLevelDocsWithLimits`：`docs/` 顶层 Markdown 被采集，`docs/nested/*.md` 不采集，docs 文件数量上限生效，单文件内容截断后不会抽取截断后的 token。
- `TestExtractorIgnoresGeneratedArtifactReadmeCandidates`：既有 Space `artifacts/` generated README 过滤回归仍保留。

## 构建验证

命令：

```bash
GOCACHE=/tmp/code-scalpel-go-cache go build ./...
```

结果：通过。

结论：worker 装配 `files.NewService` 与 lexicon source provider adapter 后，全仓编译无破坏。

## 全量测试

命令：

```bash
GOCACHE=/tmp/code-scalpel-go-cache go test ./...
```

结果：通过。

结论：既有双子模块与其他 Go 包测试未回归。

## 未执行项

- 按用户要求未运行 git。
- 按用户要求未运行 docker。
- 未跑真实 dogfooding 队列任务；本次以源码读取通道装配、单测与全量 Go 测试作为闭环证据。
