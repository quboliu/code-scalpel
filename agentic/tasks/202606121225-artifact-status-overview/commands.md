# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606121225` |
| 2 | `rg --files agentic/tasks/202603100322-_template web/app internal cmd pkg \| head -200` | 勘察仓库任务模板和相关代码文件 | 成功，列出模板、前后端文件 |
| 3 | `rg -n "artifacts\|tracks\|rerun\|layout/communities\|layout/rebuild\|profile\|lexicon\|readme\|diagram\|Overview\|codesets" web/app internal cmd pkg` | 初步搜索 profile 合一、artifact、layout 与页面落点 | 成功，输出较长并被截断；确认存在 profile 迁移、rerun API 与概览页 profile 渲染 |
| 4 | `sed -n ... agentic/tasks/202603100322-_template/*.md` | 读取任务文档模板 | 部分成功；`commands.md` 模板不存在 |
| 5 | `apply_patch` | 创建任务文档骨架 | 成功 |
| 6 | `sed` / `rg` 多次读取 `pkg/api/artifact`、`pkg/api/graph`、`web/app/src/lib/api.ts`、概览页、术语册页 | 现状勘察：确认 profile 轨、rerun API、layout version API、旧状态条位置 | 成功 |
| 7 | `rg -n "rebuild" web/app/src/lib/api.ts web/app/src/app/(dashboard)/codesets/[id]/graph` | 搜索前端 layout rebuild client | 失败：shell 未转义路径括号 |
| 8 | `rg -n "rebuild" web/app/src/lib/api.ts 'web/app/src/app/(dashboard)/codesets/[id]/graph'` | 重新搜索前端 layout rebuild client | 成功，无匹配，确认需新增 client |
| 9 | `apply_patch` | 新增后端聚合接口、测试、前端状态组件、移除术语册旧状态条 | 成功 |
| 10 | `gofmt -w pkg/api/artifact/dto.go pkg/api/artifact/status.go pkg/api/artifact/service.go pkg/api/artifact/handler.go pkg/api/router.go pkg/api/artifact/service_m2_test.go` | 格式化 Go 改动 | 成功 |
| 11 | `rg -n "useMutation\|useQueryClient\|FileText\|Skeleton\|Badge\|toast\|ApiError\|ArtifactTrackRun\|statusQuery\|ArtifactStatusBar" ...` | 检查术语册页清理后的遗留引用 | 成功，发现需恢复仍在使用的 `Badge`/`Skeleton` 并删除无用 hooks/import |
| 12 | `apply_patch` | 修正术语册页 import | 成功 |
| 13 | `GOCACHE=/tmp/go-cache go test ./pkg/api/artifact` | 改动 Go 包定向测试 | 成功 |
| 14 | `GOCACHE=/tmp/go-cache go build ./...` | 用户指定后端构建门禁 | 成功 |
| 15 | `npm run build`（workdir: `web/app`） | 用户指定前端构建门禁 | 成功；仅输出仓库既有 lint warning |
| 16 | `rg -n "GET\\(\\\"/:id/artifacts/status\|ArtifactProductStatus\|ArtifactProductStatusGrid\|ArtifactStatusBar\|rebuildLayout\|status: \\(projectId" ...` | 复核新接口、前端接入与旧组件清理 | 成功，确认新落点存在 |
| 17 | `rg -n "artifact-runs\|语义增强\|TRACK_ORDER\|ArtifactStatusBar" web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` | 复核术语册页旧状态条移除 | 成功，无匹配，退出码 1 表示无残留 |
| 18 | `apply_patch` | 更新任务文档与 `/tmp/status-bar-report.md` | 成功 |
