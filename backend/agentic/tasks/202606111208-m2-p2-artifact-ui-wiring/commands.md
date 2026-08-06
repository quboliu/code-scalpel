# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 通过，输出 `202606111208` |
| 2 | `sed -n '1,260p' docs/adr/0020-artifact-pipeline-and-lexicon.md` | 阅读 ADR 0020 | 通过 |
| 3 | `sed -n '1,320p' /tmp/m2-p1-report.md` | 阅读 P1 对接合同 | 通过 |
| 4 | `rg --files pkg/artifact pkg/lexicon pkg/api web/app agentic/tasks/202603100322-_template` | 搜索相关文件 | 通过 |
| 5 | `mkdir -p agentic/tasks/202606111208-m2-p2-artifact-ui-wiring` | 创建任务目录 | 通过 |
| 6 | `sed -n '1,220p' agentic/tasks/202603100322-_template/01-requirements.md` | 阅读需求模板 | 通过 |
| 7 | `sed -n '1,220p' agentic/tasks/202603100322-_template/02-current-state.md` | 阅读现状模板 | 通过 |
| 8 | `sed -n '1,220p' agentic/tasks/202603100322-_template/03-design.md` | 阅读设计模板 | 通过 |
| 9 | `apply_patch` | 新增任务 01/02/03 与 commands 初稿 | 通过 |
| 10 | `sed -n ... pkg/artifact/handlers.go pkg/artifact/processor.go pkg/artifact/types.go internal/models/artifact_run.go internal/models/lexicon_term.go` | 阅读 artifact 与 lexicon P1 现状 | 通过 |
| 11 | `sed -n ... pkg/api/space/service.go pkg/api/space/blob_store.go pkg/api/space/dto.go` / `rg ... pkg/api/space internal/models pkg/assets pkg/api` | 阅读 Space/CAS 写入和资产归属校验 | 通过 |
| 12 | `sed -n ... pkg/api/artifact/* pkg/api/router.go` / `rg ...` | 阅读 artifact API 与路由占用情况 | 通过 |
| 13 | `sed -n ... pkg/api/doccreation pkg/api/drawchat pkg/api/diagramset cmd/worker/main.go` / `rg ...` | 阅读文/表生成和 worker 接线入口 | 通过 |
| 14 | `apply_patch` | 新增 lexicon markdown/csv exporter、store 查询、导出测试 | 通过 |
| 15 | `apply_patch` | 修改 artifact handler 类型、lexicon 双形态导出、文/表 handler | 通过 |
| 16 | `apply_patch` | 修改 generation worker 接线 Space/doc/diagram publisher | 通过 |
| 17 | `apply_patch` | 新增 lexicon/artifact_runs API DTO、service、handler、API 测试 | 通过 |
| 18 | `gofmt -w ... && GOCACHE=/tmp/cs-gocache go test ./pkg/lexicon ./pkg/api/artifact ./pkg/artifact` | 后端目标包测试 | 首次失败：sqlite AutoMigrate 触发 `gen_random_uuid()` 语法错误；改最小 DDL 后通过 |
| 19 | `apply_patch` | 新增前端 API 类型/方法、codeset 导航、术语册页面 | 通过 |
| 20 | `npx tsc --noEmit` | 前端类型检查 | 首次失败：缺本地 `node_modules` 时 npx 请求 npm registry，DNS `EAI_AGAIN` |
| 21 | `npm ci --no-audit --no-fund` | 安装前端依赖 | 通过 |
| 22 | `npx tsc --noEmit` | 前端类型检查 | 通过 |
| 23 | `GOCACHE=/tmp/cs-gocache go build ./...` | 全量 Go 构建 | 通过 |
| 24 | `GOCACHE=/tmp/cs-gocache go test ./...` | 全量 Go 测试 | 通过 |
| 25 | `npm run build` | Next.js 生产构建 | 通过；仅输出既有 lint warnings |
| 26 | `apply_patch` | 写入 `04-verification.md`、`05-delivery.md` 与 `/tmp/m2-p2-report.md` | 通过 |
