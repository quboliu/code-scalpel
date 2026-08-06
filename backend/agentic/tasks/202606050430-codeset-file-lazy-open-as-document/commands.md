# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore agent | 摸 doc 详情页 + codeset 内容/promote 语义 | promote 复制+溯源、非幂等、字段未暴露 |
| 2 | AskUserQuestion | 选接入机制 | 点开即懒接入(get-or-create) |
| 3 | Edit ×多（Go + TS） | promote 幂等 / DTO 增字段 / DocumentItem 字段 / feed 去重 / 卡片懒接入 / 删死代码 | 成功 |
| 4 | `go build ./pkg/api/doccollection/...` + `go build ./...` | Go 编译 | OK |
| 5 | `npx tsc --noEmit` | 前端类型 | exit 0 |
| 6 | `docker compose build server frontend` | 重建双镜像（next build 门禁） | Built exit 0 |
| 7 | `docker compose up -d server frontend` | 重启主栈 | 就绪 |
| 8 | curl 真实 API（login/my-files/promote×2/documents GET） | 幂等+source+markdown 验证 | 同 doc id、source ✓、md 7029 |
| 9 | frontend-verify 点 codeset 卡 | 跳文档详情 + 预览 | /doc-collections/{uuid}、hasPreview、error=0 |
