# 命令与工具记录
| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | git show c6126a3^:page.legacy.tsx | 捞旧 PublishToSpacePanel 参考 | 得字段/逻辑 |
| 2 | grep publishDraft api.ts | 查签名 | project_id 必填等 |
| 3 | curl 真后端 publish | 验证发布 API | 成功返回 space_item.path |
| 4 | npx tsc --noEmit | 类型检查 | exit 0 |
| 5 | puppeteer + chromium | 对话框 UI e2e | 打开/下拉/错误处理截图 |
| 6 | ops/rebuild.sh frontend | 部署 | 成功 |
