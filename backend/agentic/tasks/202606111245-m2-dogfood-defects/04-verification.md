# 验证记录

## 红灯验证

命令：

```bash
GOCACHE=/tmp/codescalpel-gocache go test ./pkg/lexicon ./pkg/api/space
```

结果：失败符合预期。

- `TestEngineBuildFailsWhenGraphIsNotConfigured`：当前代码对 nil graph 返回 nil error，暴露 lexicon fail-closed 缺口。
- `TestEngineBuildFailsWhenNonEmptyGraphYieldsZeroCandidates`：当前代码对非空图零候选返回 nil error，暴露双保险缺口。
- `pkg/api/space` 编译失败：`models.SpaceFileKindMermaid` 未定义，证明 `.mmd` 不是已支持的 Space 文件类型。

## 定向验证

命令：

```bash
GOCACHE=/tmp/codescalpel-gocache go test ./pkg/lexicon ./pkg/api/space
```

结果：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/lexicon	0.015s
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/space	0.019s
```

补充不可达错误透传测试后再次运行：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/lexicon	0.015s
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/space	(cached)
```

覆盖点：

- nil graph：`lexicon graph is not configured`，轨道会 failed。
- Neo4j 不可达：图读取错误原样透传，轨道会 failed。
- 非空图零候选：返回包含 `graph_nodes=79441 candidates=0` 的诊断错误。
- 空图空册：节点数为 0 时允许 `candidate_count=0`、`term_count=0` 成功。
- `.mmd`：识别为 `mermaid`，MIME 为 `text/vnd.mermaid; charset=utf-8`，作为 UTF-8 文本写入。
- `.md`：既有 markdown 推断和上传文本测试继续通过。

## 全量验证

命令：

```bash
GOCACHE=/tmp/codescalpel-gocache go build ./...
```

结果：通过。

命令：

```bash
GOCACHE=/tmp/codescalpel-gocache go test ./...
```

结果：通过。

## 调试清理

命令：

```bash
rg -n "\[DEBUG-|debug-a|DEBUG-" pkg/lexicon pkg/api/space internal/models cmd/worker -S
```

结果：无匹配；没有临时调试日志残留。

## 未执行项

- 按用户要求未运行 git。
- 按用户要求未运行 docker。
- 未跑 live 环境症状复测；本次用单测和全量 Go build/test 做本地闭环。
