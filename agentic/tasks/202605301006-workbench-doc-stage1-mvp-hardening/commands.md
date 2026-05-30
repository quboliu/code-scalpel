# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `mkdir -p ... && cat > 01-requirements.md && cat > commands.md` | 创建 Stage 1 任务目录、需求分析和命令记录 | 成功 |
| 2 | `sed -n '1,260p' pkg/api/doccollection/service.go` | 读取 Doc Collections service 当前删除逻辑 | 成功 |
| 3 | `find pkg/api/doccollection -maxdepth 1 -type f && rg -n "DeleteCollection|..." pkg/api/doccollection -S` | 查看 doccollection 文件和测试现状 | 成功，当前无 service 测试文件 |
| 4 | `cat internal/models/document_collection.go` | 读取 collection 模型字段 | 成功 |
| 5 | `sed -n '1,190p' pkg/api/doccollection/handler.go` | 读取 DeleteCollection handler 错误映射 | 成功 |
| 6 | `sed -n '1,80p' pkg/api/doccreation/service.go` | 读取 `CreationDraftsCollectionSlug` 定义与 ensure 逻辑 | 成功 |
| 7 | `rg -n "sqlite|sqlmock|..." go.mod go.sum pkg internal -S` | 确认测试可用 sqlite 依赖与项目测试模式 | 成功 |
| 8 | `sed -n '880,940p' pkg/api/doccollection/service.go` | 读取 service 私有查询 helper | 成功 |
| 9 | `cat > 02-current-state.md && cat > 03-design.md` | 落盘 Stage 1 当前状态与方案设计 | 成功 |
| 10 | `apply_patch` | 新增共享 slug 常量、删除保护、handler 409 映射和 service 测试 | 成功 |
| 11 | `/usr/local/go/bin/gofmt -w ...` | 格式化本轮 Go 改动 | 成功 |
| 12 | `/usr/local/go/bin/go test ./pkg/api/doccollection ./pkg/api/doccreation` | 运行目标 Go 测试 | 成功 |
| 13 | `apply_patch` | 回填 Stage 0 总矩阵中 `creation-drafts` 保护状态 | 成功 |
| 14 | `cat > 04-verification.md && cat > 05-delivery.md && cat > commands.md` | 回填验证、交付和完整命令记录 | 成功 |
