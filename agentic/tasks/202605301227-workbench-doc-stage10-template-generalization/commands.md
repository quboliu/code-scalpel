# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，输出 `202605301227`。 |
| 2 | `mkdir -p ... && cat > 01-requirements.md` | 创建 Stage 10 任务目录与需求文档 | 成功。 |
| 3 | `mv agentic/tasks/202605301230-workbench-doc-stage10-template-generalization agentic/tasks/202605301227-workbench-doc-stage10-template-generalization` | 修正 task-id 分钟 | 成功。 |
| 4 | `rg -n "DocumentTemplate|document_template|TemplateVersion|templates|ListTemplates|GetTemplate|template_version|BodyMarkdown|Visibility|Slug" ...` | 定位现有模板模型、API 与前端模板选择路径 | 成功。 |
| 5 | `sed -n ... internal/models/doc_creation.go pkg/api/doccreation/*.go web/app/src/...` | 阅读模板模型、listTemplates、前端控制面板关键代码 | 成功。 |
| 6 | `cat > 02-current-state.md && cat > 03-design.md` | 落盘现状分析与方案设计 | 成功。 |
| 7 | `apply_patch` | 实施 Stage 10 后端 API、sanitizer、前端入口和单测 | 成功。 |
| 8 | `cat > scripts/workbench-doc-template-smoke.mjs` | 新增 Stage 10 模板泛化专项 smoke | 成功。 |
| 9 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation && cd web/app && npx -y tsc --project tsconfig.json --noEmit && cd ../.. && node --check scripts/workbench-doc-template-smoke.mjs` | 快速验证 Go 单测、前端类型和 template smoke 语法 | 通过。 |
| 10 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend && ... health loop ...` | 构建并启动 smoke stack，检查 API 与前端健康状态 | 通过，API `200`，前端 `200`。 |
| 11 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh && WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-citation-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-template-smoke.mjs` | 完整 Workbench Doc 回归冒烟 | 通过：API 24/24、浏览器通过、发布 21/21、Draw 14/14、preset 12/12、collab 11/11、citation 12/12、template 11/11。 |
| 12 | `cat > 04-verification.md && cat > 05-delivery.md` | 落盘 Stage 10 验证与交付总结 | 成功。 |
