# 04 验证

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w internal/models/document_comments.go cmd/server/main.go pkg/api/doccreation/comments.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go` | 通过 |
| 后端测试 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 |
| 前端 TypeScript | `cd web/app && npm exec -- tsc --noEmit` | 通过 |

## 覆盖结论

- 新增 `document_comment_threads` / `document_comments`。
- API 支持 list/create/reply/resolve。
- commenter 可创建/回复；viewer 不可创建。
- owner 可 resolve。
- 前端 Workbench Doc 已新增评论线程面板。
