# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202605300404` |
| 2 | `rg -n "DocumentTemplate|document_template|TemplateVersion|diagram_set" ...` | 查找模板和图表模板现有实现 | 成功 |
| 3 | `sed -n ... agentic/tasks/202603100322-_template/...` | 读取任务文档模板 | 成功 |
| 4 | `sed -n ... service.go dto.go models api.ts diagramset handler/service` | 阅读 Doc Creation、模板和 Diagram Set 现状 | 成功 |
| 5 | `mkdir -p agentic/tasks/202605300404-doc-creation-template-source` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 新增需求、现状、设计、验证、交付和命令记录 | 成功 |
| 7 | `multi_agent_v1.spawn_agent` | 并行委托前端 `/workbench/doc` 模板来源选择器实现 | 成功，worker 修改 `page.tsx` 并返回验证结果 |
| 8 | `apply_patch` | 修改 Doc Creation 后端 service、handler 与单测，接入文档模板和图表模板来源 | 成功 |
| 9 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go pkg/api/doccreation/handler.go` | 格式化 Go 文件 | 成功 |
| 10 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 初次运行 Doc Creation 单测 | 失败，sqlite 测试库缺少 `document_templates` 表 |
| 11 | `apply_patch` | 补充 sqlite 测试 schema 的 `document_templates`、`document_template_versions`、`diagram_sets` | 成功 |
| 12 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 格式化并重跑 Doc Creation 单测 | 成功 |
| 13 | `apply_patch` | 临时新增 `web/app/tsconfig.workbench-doc-check.json` | 成功 |
| 14 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 窄范围前端类型检查 | 成功 |
| 15 | `apply_patch` | 删除临时窄范围 tsconfig | 成功 |
| 16 | `/usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/api/diagramset` | 运行 Doc Creation 与 DiagramSet API 包测试 | 成功 |
| 17 | `SERVER_PORT=18080 DB_PORT=5433 /usr/local/go/bin/go run ./cmd/server` | 启动本地后端用于冒烟 | 成功，监听 `:18080`；验证后已停止 |
| 18 | `NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004` | 启动本地前端用于冒烟 | 成功，监听 `http://localhost:3004`；验证后已停止 |
| 19 | `node --input-type=module ...` | API 预检登录、模板、图表模板、项目来源 | 成功，模板 2 个、图表模板 141 个、项目 7 个 |
| 20 | `node --input-type=module ...` | 初次 Puppeteer UI 冒烟 | 失败，等待超时；后续定位为脚本输入未触发 React state |
| 21 | `node --input-type=module ...` | 分段日志和截图定位 UI 加载状态 | 成功，确认登录态、页面加载、模板/图表列表正常 |
| 22 | `node --input-type=module ...` | 二次 Puppeteer UI 冒烟 | 失败，脚本误选草稿 `select`，导致 plan 未带模板 ID |
| 23 | `node --input-type=module ...` | 修正为按 option value 精准选择模板后重跑 UI 冒烟 | 成功，验证 plan、proposal、evidence、revision 模板来源闭环；截图 `/tmp/workbench-doc-template-source.png` |
| 24 | `/usr/local/go/bin/go test ./pkg/api/...` | 扩大运行 API 包测试 | 成功 |
| 25 | `git diff --check` | 检查 whitespace error | 成功 |
| 26 | `rm -f web/app/tsconfig.workbench-doc-check.tsbuildinfo` | 清理临时 TypeScript 增量缓存 | 成功 |
| 27 | `apply_patch` | 更新 `04-verification.md` 与 `05-delivery.md` | 成功 |
| 28 | `git status --short` / `git diff --stat` | 提交前检查工作区和改动范围 | 成功 |
| 29 | `git add ... && git diff --cached --stat` | 暂存本任务代码和任务文档 | 成功 |
