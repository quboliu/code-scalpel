# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606010457` |
| 2 | `rg --files` | 初步了解仓库文件结构 | 成功 |
| 3 | `rg -n "UpdateDiagramSetRequest\|func .*Update\|PATCH /diagrams\|DiagramSet" ...` | 搜索 DiagramSet 后端与前端使用点 | 成功 |
| 4 | `rg -n "load-diagram\|diagram=\|useDrawProject\|persistence\|SaveAsDialog\|TopToolbar\|saveBadge\|AIChat\|loadProject\|setSource\|source" ...` | 搜索 Draw 持久化与深链现状 | 成功 |
| 5 | `git status --short` | 确认工作区初始状态 | 成功，初始无变更 |
| 6 | `sed ... pkg/models/diagram_set.go` | 查找模型文件路径 | 失败，实际路径为 `internal/models/diagram_set.go` |
| 7 | `rg --files \| rg 'diagram.*set\|diagram_set\|models'` | 定位 DiagramSet model | 成功 |
| 8 | `rg -n "saveBadge\|saving\|已保存\|保存中\|save status\|auto" ...` | 查找 Doc saveBadge 参考实现 | 成功 |
| 9 | `mkdir -p agentic/tasks/202606010457-draw-server-draft-persistence` | 创建任务文档目录 | 成功 |
| 10 | `apply_patch` | 创建 01/02/03/commands 文档 | 成功 |
| 11 | `apply_patch` | 修改后端 DTO/service/test，新增前端服务端草稿 hook 并接入 DrawShell/TopToolbar | 成功 |
| 12 | `gofmt -w pkg/api/diagramset/dto.go pkg/api/diagramset/service.go pkg/api/diagramset/service_test.go` | 格式化 Go 文件 | 失败，`gofmt` 不在 PATH |
| 13 | `command -v go` / `command -v gofmt` / `ls /usr/local/go/bin` | 定位 Go 工具链 | 成功，Go 工具在 `/usr/local/go/bin` |
| 14 | `/usr/local/go/bin/gofmt -w pkg/api/diagramset/dto.go pkg/api/diagramset/service.go pkg/api/diagramset/service_test.go` | 格式化 Go 文件 | 成功 |
| 15 | `/usr/local/go/bin/go test ./pkg/api/diagramset/...` | 后端 DiagramSet 单测 | 失败，默认 `$HOME/.cache/go-build` 只读 |
| 16 | `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` | 后端 DiagramSet 单测 | 成功 |
| 17 | `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go build ./...` | 全仓 Go 编译 | 成功 |
| 18 | `npm run build`（`web/app`） | 前端生产构建、lint、TS 检查 | 成功 |
| 19 | `apply_patch` | 修正服务端草稿 hook 的 PATCH 串行队列并补交付文档 | 成功 |
| 20 | `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` | 修正后复跑后端 DiagramSet 单测 | 成功 |
| 21 | `npm run build`（`web/app`） | 修正后复跑前端构建 | 成功 |
| 22 | `git diff --check` | 检查 diff 空白与冲突标记 | 成功 |
