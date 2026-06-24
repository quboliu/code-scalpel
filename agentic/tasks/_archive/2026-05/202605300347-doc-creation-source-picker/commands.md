# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202605300347` |
| 2 | `rg -n "projects:|listProjects|api\\.projects|fetchApi<.*Project|/projects" web/app/src/lib/api.ts web/app/src/app/(dashboard) ...` | 查找项目 API 和前端引用 | 失败，shell 未转义括号路径 |
| 3 | `sed -n ... api.ts project/handler.go project/service.go` | 阅读项目 API client 和后端项目列表实现 | 成功，确认 `api.projects.list` 可复用 |
| 4 | `sed -n ... agentic/tasks/202603100322-_template/...` | 读取任务文档模板 | 成功 |
| 5 | `rg -n "SourceProjectIDs|source_project_ids|GeneratePlan..."` | 查找 Doc Creation 来源字段和生成链路 | 成功 |
| 6 | `sed -n ... service.go dto.go service_test.go` | 阅读来源校验、proposal/apply 和现有单测 | 成功 |
| 7 | `mkdir -p agentic/tasks/202605300347-doc-creation-source-picker` | 创建任务目录 | 成功 |
| 8 | `apply_patch` | 新增本任务需求、现状、设计、验证、交付和命令记录 | 成功 |
| 9 | `apply_patch` | 修改 `service.go`，让 proposal/revision 延续 `source_project_ids` 与 `evidence_refs` | 成功 |
| 10 | `apply_patch` | 修改 `service_test.go`，增加来源 preview/helper 测试 | 成功 |
| 11 | `apply_patch` | 修改 `api.ts` 和 `workbench/doc/page.tsx`，接入项目来源选择 UI 与计划入参 | 成功 |
| 12 | `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go` | 格式化 Go 文件 | 失败，本机 PATH 无 `gofmt` |
| 13 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go` | 使用显式 Go 路径格式化 Go 文件 | 成功 |
| 14 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 运行 Doc Creation 后端单测 | 成功 |
| 15 | `apply_patch` | 临时新增 `web/app/tsconfig.workbench-doc-check.json` | 成功 |
| 16 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 前端窄范围类型检查 | 成功 |
| 17 | `apply_patch` + `rm -f web/app/tsconfig.workbench-doc-check.tsbuildinfo` | 删除临时 TypeScript 检查配置和构建缓存 | 成功 |
| 18 | `SERVER_PORT=18080 DB_PORT=5433 /usr/local/go/bin/go run ./cmd/server` | 启动本分支后端用于冒烟 | 成功，监听 `:18080` |
| 19 | `npm run dev -- --hostname 0.0.0.0 --port 3004` | 误启动前端，未带 API 环境变量 | 已停止 |
| 20 | `NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004` | 启动本分支前端用于冒烟 | 成功，监听 `:3004` |
| 21 | `node <<'NODE' ... puppeteer-core ...` | 浏览器冒烟：选择来源后创建 plan、生成 proposal、接受并查 API 持久化 | 成功，截图 `/tmp/workbench-doc-source-picker.png` |
| 22 | `multi_agent_v1.spawn_agent` | 并行只读审查当前 diff 的来源闭环风险 | 成功，发现生成前未同步来源和旧 proposal fallback 风险 |
| 23 | `apply_patch` | 更新设计文档，补充生成前同步、旧 proposal fallback、来源重新校验 | 成功 |
| 24 | `apply_patch` | 修改后端：generate/apply 重新校验来源，apply 从 plan fallback 来源 | 成功 |
| 25 | `apply_patch` | 修改前端：生成建议前同步当前表单到 active plan | 成功 |
| 26 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation` | 运行补丁后的格式化与后端单测 | 失败，sqlite AutoMigrate 不支持 `gen_random_uuid()` 默认表达式 |
| 27 | `apply_patch` | 改用手写 sqlite 测试 schema | 成功 |
| 28 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation` | 重新运行后端单测 | 成功 |
| 29 | `apply_patch` + `tsc --project tsconfig.workbench-doc-check.json` + cleanup | 重新运行前端窄范围类型检查 | 成功 |
| 30 | `node <<'NODE' ... puppeteer-core ...` | 浏览器冒烟：先创建 0 来源 plan，再改来源后生成建议 | 失败，`PATCH /plans/:id` 对空模板 ID 返回 400 |
| 31 | `apply_patch` | 放宽 `UpdatePlanRequest` 中 target/template UUID 字段 binding，由 service 解析空字符串 | 成功 |
| 32 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation` | 验证 DTO 修复后的后端单测 | 成功 |
| 33 | `SERVER_PORT=18080 DB_PORT=5433 /usr/local/go/bin/go run ./cmd/server` | 重启本分支后端加载 DTO 修复 | 成功，监听 `:18080` |
| 34 | `node <<'NODE' ... puppeteer-core ...` | 浏览器冒烟：先建 plan，后改来源，再生成/接受并查 API | 成功，proposal/revision 均含来源，截图 `/tmp/workbench-doc-source-picker-sync.png` |
| 35 | `apply_patch` | 前端当前计划摘要增加“来源待同步”提示 | 成功 |
| 36 | `apply_patch` + `tsc --project tsconfig.workbench-doc-check.json` + cleanup | 验证待同步提示后的前端窄范围类型检查 | 成功 |
| 37 | `node <<'NODE' ... puppeteer-core ...` | 浏览器冒烟：验证来源待同步提示与生成前同步 | 成功，proposal `46892969-1e01-4839-8482-4536b7c58fb2`，截图 `/tmp/workbench-doc-source-picker-pending-sync.png` |
| 38 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 39 | `write_stdin` / `Ctrl-C` | 停止本地前端和后端冒烟服务 | 成功 |
| 40 | `multi_agent_v1.close_agent` | 关闭并行只读审查 subagent | 成功 |
| 41 | `git add ...` | 暂存本任务代码与任务文档 | 成功 |
| 42 | `git diff --cached --check` / `git diff --cached --stat` | 检查暂存 diff 与提交范围 | 成功 |
