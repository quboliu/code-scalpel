# 04 验证

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w pkg/api/documenttemplate/... pkg/api/router.go` | 通过 |
| 后端测试 | `/usr/local/go/bin/go test ./pkg/api/documenttemplate ./pkg/api/doccreation` | 通过 |
| 前端 TypeScript | `cd web/app && npm exec -- tsc --noEmit` | 通过 |

## 覆盖结论

- 新增独立 `/document-templates` API。
- 支持 list/create/get/update/create version/set default/archive。
- system template read-only 已由测试覆盖。
- 前端新增 `/document-templates` 管理页和导航入口。
