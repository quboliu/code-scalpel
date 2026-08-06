# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，输出 `202605301239`。 |
| 2 | `mkdir -p ... && cat > 01-requirements.md` | 创建 Stage 11 任务目录与需求文档 | 成功。 |
| 3 | `mv agentic/tasks/202605301235-workbench-doc-stage11-final-gaps agentic/tasks/202605301239-workbench-doc-stage11-final-gaps` | 修正 task-id 分钟 | 成功。 |
| 4 | `rg -n "normalizePlanJSON|PlanJSON|CreatePlan|UpdatePlan|mustMarshalMap|sameStructuredObject|proposalPatch\(|skill_namespace|namespace" ...` | 定位 plan_json、proposal patch、前端解析和发布 smoke 当前实现 | 成功。 |
| 5 | `sed -n ... pkg/api/doccreation/service.go web/app/src/app/(dashboard)/workbench/doc/page.tsx scripts/workbench-doc-publish-smoke.mjs` | 阅读 Stage 11 相关关键代码 | 成功。 |
| 6 | `cat > 02-current-state.md && cat > 03-design.md` | 落盘现状分析与方案设计 | 成功。 |
| 7 | `apply_patch` | 实施 template_recommendation、namespace_chain、前端展示、发布 smoke 多 project 验证和单测 | 成功。 |
| 8 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation && cd web/app && npx -y tsc --project tsconfig.json --noEmit && cd ../.. && node --check scripts/workbench-doc-publish-smoke.mjs` | 快速验证 Go 单测、前端类型和发布 smoke 语法 | 通过。 |
| 9 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend && ... health loop ...` | 构建并启动 smoke stack，检查 API 与前端健康状态 | 通过，API `200`，前端 `200`。 |
| 10 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh && WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-citation-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-template-smoke.mjs` | 完整 Workbench Doc 回归冒烟 | 通过：API 24/24、浏览器通过、发布 25/25、Draw 14/14、preset 12/12、collab 11/11、citation 12/12、template 11/11。 |
| 11 | `cat > 04-verification.md && cat > 05-delivery.md` | 落盘 Stage 11 验证与交付总结 | 成功。 |
| 12 | `apply_patch` | 校准 canonical PRD 闭环矩阵并追加 Stage 11 闭环记录 | 成功。 |
