# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read 模型/ListMyFiles/PromoteFile/迁移范式 | 摸清改造点 + Document 无软删 | 确认 |
| 2 | Edit ×3（Go） | ListMyFiles 排除 + PromoteFile 拒绝 + 新增 Purge 迁移 + main 注册 | 成功 |
| 3 | `go build ./...` | 编译 | OK |
| 4 | curl API（启动前） | 数脏文档 | 5 junk / 16 total |
| 5 | `docker compose build server` + `up -d server` | 重建重启（迁移执行） | Built；日志 removed rows=5 |
| 6 | curl API（启动后） | 验脏行=0 / ListMyFiles 排除 / promote 拒绝 | 0 junk(16→11)；md 0 profile-card；promote 400 |
| 7 | frontend-verify 终态 | 页干净 | 11 卡 0 profile-card 0 首字母封面 error=0 |
