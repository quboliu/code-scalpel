# commands

任务：`202605301136-workbench-doc-stage6-doc-draw-integration`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成本阶段 task-id 时间前缀。 | 输出 `202605301136` |
| 2 | `find agentic/tasks/202605300255-workbench-doc-prd ...` / `rg ...` | 提取 PRD 与矩阵中 Doc/Draw、diagram 相关要求。 | 确认 US-28、US-29、Doc/Draw 后置未闭环 |
| 3 | `sed -n '100,155p' agentic/tasks/202605300255-workbench-doc-prd/prd.md` | 读取 PRD 中图表占位、Doc skill 调 draw、范围外与测试决策。 | 确认设计边界 |
| 4 | `find pkg internal web/app/... | rg 'diagram|draw'` / `rg ...` | 盘点现有 Draw/Diagram Sets 后端与前端能力。 | 找到可复用的 `pkg/api/diagramset` 与 Diagram Sets 页面 |
| 5 | `sed ... pkg/api/diagramset/... internal/models/diagram_set...` | 阅读 DiagramSet request/model/version service。 | 确认可复用 DiagramSet + Version 服务，发现 Create 未写 `owner_id` |
| 6 | `rg ... pkg/api/doccreation/...` / `sed ...` | 阅读 Doc Creation diagram_set_ids、proposal patch、render 与 DTO 路径。 | 确认当前只记录 diagram refs，未内联图表代码块 |
| 7 | `cat > agentic/tasks/202605301136-workbench-doc-stage6-doc-draw-integration/...` | 创建 Stage 6 需求、现状、设计、命令文档。 | 成功 |
| 8 | `apply_patch` | 修改 DiagramSet service，新增 `CreateAIGenerated` 并写 `owner_id`。 | 成功 |
| 9 | `apply_patch` | 修改 Doc Creation service/dto/handler/router，新增 diagram asset publisher、内联图表块、保存 proposal diagram API。 | 成功 |
| 10 | `apply_patch` | 新增/更新 Go 单元测试，覆盖 DiagramSet ownership、proposal diagram asset 保存、diagram usage metadata。 | 成功 |
| 11 | `apply_patch` | 更新前端 API client 与 Workbench Doc evidence 面板，展示图表块并支持保存资产。 | 成功 |
| 12 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/api/diagramset` | 格式化并测试相关 Go 包。 | 通过 |
| 13 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 前端类型验证。 | 通过 |
| 14 | `apply_patch` | 新增 `scripts/workbench-doc-draw-smoke.mjs`。 | 成功 |
| 15 | `node --check scripts/workbench-doc-draw-smoke.mjs` | Stage 6 专项 smoke 脚本语法检查。 | 通过 |
| 16 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose ... up -d server frontend && ... curl 8280/3200` | 重建 server/frontend，启动 smoke stack 并健康检查。 | 通过，`health api=200 web=200` |
| 17 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh` | Doc Creation API 回归。 | 通过，`pass=24 fail=0 total=24` |
| 18 | `WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs` | Workbench Doc 浏览器回归。 | 通过 |
| 19 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | Stage 5 Space 发布专项回归。 | 通过，`pass=21 fail=0 total=21` |
| 20 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs` | Stage 6 Doc/Draw 专项验证。 | 通过，`pass=14 fail=0 total=14` |
| 21 | `cat > 04-verification.md / 05-delivery.md / commands.md` | 回填 Stage 6 验证、交付和命令记录。 | 成功 |
