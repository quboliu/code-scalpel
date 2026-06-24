# commands

任务：`202605301154-workbench-doc-stage7-presets`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "preset|doc_creation_presets|创作 preset|保存为 preset|复用" ...` | 搜索 PRD、矩阵、现有代码中的 preset 实现。 | 确认 US-34 未实现，代码中无 preset 模型/API/UI |
| 2 | `find scripts/migrations ...` / `rg -n "AutoMigrate|doc_creation" ...` | 了解本仓库 DB 迁移方式。 | 确认当前 server 使用 GORM AutoMigrate 管理 doc creation 模型 |
| 3 | `sed -n ... internal/models/doc_creation.go cmd/server/main.go` | 阅读 Doc Creation model 和 AutoMigrate 注册点。 | 确定新增 `DocCreationPreset` 并加入 AutoMigrate |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id。 | 输出 `202605301154` |
| 5 | `cat > agentic/tasks/202605301154-workbench-doc-stage7-presets/...` | 创建 P 级需求、现状、设计、命令文档。 | 成功 |
| 6 | `apply_patch` | 新增 `DocCreationPreset` model 并加入 server AutoMigrate。 | 成功 |
| 7 | `apply_patch` | 新增 preset DTO、service、handler routes 和 tests。 | 成功 |
| 8 | `apply_patch` | 前端 API client 与 Workbench Doc preset 面板。 | 成功 |
| 9 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation` | Go 格式化和 doccreation 单元测试。 | 通过 |
| 10 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 前端类型验证。 | 通过 |
| 11 | `apply_patch` | 新增 `scripts/workbench-doc-preset-smoke.mjs`。 | 成功 |
| 12 | `node --check scripts/workbench-doc-preset-smoke.mjs` | Stage 7 专项 smoke 语法检查。 | 通过 |
| 13 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose ... up -d server frontend && ... curl 8280/3200` | 重建 server/frontend，启动 smoke stack，验证 AutoMigrate 与健康检查。 | 通过，`health api=200 web=200` |
| 14 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh` | Doc Creation API 回归。 | 通过，`pass=24 fail=0 total=24` |
| 15 | `WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs` | Workbench Doc 浏览器回归。 | 通过 |
| 16 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | Stage 5 Space 发布专项回归。 | 通过，`pass=21 fail=0 total=21` |
| 17 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs` | Stage 6 Doc/Draw 专项回归初次复跑。 | 失败：脚本选到其他用户的 `ai_generated` diagram，后端 owner-only 正确返回 404 |
| 18 | `apply_patch` | 修正 draw smoke，只复用 builtin diagram，否则创建当前用户 diagram。 | 成功 |
| 19 | `node --check scripts/workbench-doc-draw-smoke.mjs && WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs` | 重新执行 Stage 6 Doc/Draw 专项回归。 | 通过，`pass=14 fail=0 total=14` |
| 20 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs` | Stage 7 preset 专项验证。 | 通过，`pass=12 fail=0 total=12` |
| 21 | `cat > 04-verification.md / 05-delivery.md / commands.md` | 回填 Stage 7 验证、交付和命令记录。 | 成功 |
