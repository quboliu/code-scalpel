# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 Stage 2 task-id 时间戳 | 成功：202605302020 |
| 2 | `rg -n "sanitize|Sanitize|redact|Redact|DLP|dlp|provider|LLM|..." ...` | 搜索当前 DLP/sanitizer/provider 现状 | 成功 |
| 3 | `sed -n ... internal/config/config.go pkg/agent/provider_registry.go pkg/api/doccreation/service.go ...` | 读取 DLP 设计所需现有代码 | 成功 |
| 4 | `sed -n ... pkg/api/doccreation/service.go internal/models/doc_creation.go pkg/agent/types.go ...` | 读取现有模板保存、模型、agent LLM interface 与前端入口 | 成功 |
| 5 | `cat > agentic/tasks/202605302020-workbench-doc-dlp-redaction/{01-requirements.md,02-current-state.md,03-design.md,commands.md}` | 写入 Stage 2 需求、现状、设计和命令记录 | 成功 |
| 6 | `apply_patch` | 新增 `pkg/dlp`、DLP 模型、AutoMigrate、doc-creation DLP API/service、前端 DLP 控制区与测试 | 成功 |
| 7 | `rg -n "CreateTemplateFromDraft\\(" pkg internal web/app/src` | 检查 `CreateTemplateFromDraft` 签名变更调用点 | 待记录 |
| 8 | `/usr/local/go/bin/gofmt -w pkg/dlp/dlp.go pkg/dlp/dlp_test.go internal/models/dlp.go cmd/server/main.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go` | 格式化 DLP 阶段 Go 变更 | 待记录 |
| 9 | `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` | 执行 DLP 模块与 doccreation 后端测试 | 待记录 |
| 10 | `cd web/app && npm exec -- tsc --noEmit` | 执行 DLP 阶段前端 TypeScript 验证 | 待记录 |
| 11 | `/usr/local/go/bin/gofmt -w ...` | 格式化 DLP 阶段 Go 变更 | 成功 |
| 12 | `/usr/local/go/bin/go test ./pkg/dlp ./pkg/api/doccreation` | 执行 DLP 模块与 doccreation 后端测试 | 成功：`ok pkg/dlp`、`ok pkg/api/doccreation` |
| 13 | `cd web/app && npm exec -- tsc --noEmit` | 执行 DLP 阶段前端 TypeScript 验证 | 成功 |
| 14 | `cat > agentic/tasks/202605302020-workbench-doc-dlp-redaction/{04-verification.md,05-delivery.md}` | 写入 Stage 2 验证与交付闭环文档 | 成功 |
