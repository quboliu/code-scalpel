# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，输出 `202605301320`。 |
| 2 | `mv agentic/tasks/202605301320-workbench-doc-stage9-citation-export agentic/tasks/202605301219-workbench-doc-stage9-citation-export` | 修正误写的 task-id 分钟，保持目录名与实际时间前缀一致 | 成功。 |
| 3 | `rg -n "evidence|Evidence|trace|Trace|citation|Citation|preview_markdown|PreviewMarkdown|markdown_snapshot|ProposalTrace|TracePanel|Evidence" ...` | 定位 citation/evidence/trace 当前实现 | 成功，确认后端 evidence refs 仅是原始 JSON，前端点击详情显示 JSON。 |
| 4 | `sed -n ... pkg/api/doccreation/service.go pkg/api/doccreation/dto.go web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 阅读生成、trace、前端 evidence panel 关键路径 | 成功，确认 citation 必须在 buildMarkdownPatch 前进入 preview。 |
| 5 | `cat > 02-current-state.md && cat > 03-design.md` | 落盘现状分析与方案设计 | 成功。 |
| 6 | `apply_patch` | 实施后端 citation refs、Markdown 脚注、前端 evidence card、单测 | 成功。 |
| 7 | `cat > scripts/workbench-doc-citation-smoke.mjs` | 新增 Stage 9 citation 专项 smoke | 成功。 |
| 8 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation && cd web/app && npx -y tsc --project tsconfig.json --noEmit && cd ../.. && node --check scripts/workbench-doc-citation-smoke.mjs` | 快速验证 Go 单测、前端类型和 citation smoke 语法 | 通过。 |
| 9 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend && ... health loop ...` | 构建并启动 smoke stack，检查 API 与前端健康状态 | 通过，API `200`，前端 `200`。 |
| 10 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh && WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-citation-smoke.mjs` | 完整 Workbench Doc 回归冒烟 | 通过：API 24/24、浏览器通过、发布 21/21、Draw 14/14、preset 12/12、collab 11/11、citation 12/12。 |
| 11 | `cat > 04-verification.md && cat > 05-delivery.md` | 落盘 Stage 9 验证与交付总结 | 成功。 |
