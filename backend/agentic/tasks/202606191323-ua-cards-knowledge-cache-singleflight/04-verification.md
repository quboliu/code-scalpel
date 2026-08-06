# 04 验证记录

## 1. 静态检查

- `gofmt -w pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go`
  - 结果: 通过，Go 文件已格式化。

## 2. 后端测试

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go test ./pkg/api/graph -run 'CardsUaKnowledge|KnowledgeGraph'` | 通过 | 覆盖 Cards UA Knowledge 相关 focused tests |
| `go test ./pkg/api/graph -run 'TestGetCardsUaKnowledgeGraph|TestCardsUaKnowledgeResponseCache|TestBuildCardsUaKnowledgeGraph|TestGraphResponseFromKnowledgeFacts|TestMergeCardsUaSemanticAssets|TestBuildCardsUaKnowledgeTour'` | 通过 | 覆盖 endpoint、cache helper、builder、semantic merge 和 tour |
| `go test ./pkg/api/graph` | 通过 | 同包回归测试 |

## 3. 验证结论

本轮改动已通过 focused tests 与 `pkg/api/graph` 全包测试。新增 full-response cache 的写入、命中、项目级 invalidation 和过期清理均有单测覆盖。
