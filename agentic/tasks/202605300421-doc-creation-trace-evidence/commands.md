# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "Doc Creation|doc creation|workbench doc|联网|trace|过程|skill|agent|web" ...` | 回看 PRD 和已落地任务，选择下一轮切片 | 成功，输出较大；`CONTEXT.md` 不存在 |
| 2 | `sed -n ... internal/models/skill.go internal/bootstrap/seed_skills.go ...` | 检查 skill namespace / Tack 是否已落地 | 成功，确认已落地 |
| 3 | `sed -n ... web/app/src/app/(dashboard)/workbench/doc/page.tsx web/app/src/lib/api.ts` | 阅读当前 TracePanel 和 proposal 类型 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202605300421` |
| 5 | `mkdir -p agentic/tasks/202605300421-doc-creation-trace-evidence` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 新增需求、现状、设计、验证、交付和命令记录 | 成功 |
| 7 | `apply_patch` | 在 Workbench Doc 页面新增 proposal 证据与过程展示组件 | 成功 |
| 8 | `apply_patch` | 临时新增 `web/app/tsconfig.workbench-doc-check.json` 用于窄范围类型检查 | 成功 |
| 9 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 执行 Workbench Doc 页面窄范围 TypeScript 检查 | 成功 |
| 10 | `apply_patch` | 删除临时窄范围 tsconfig | 成功 |
| 11 | `rm -f web/app/tsconfig.workbench-doc-check.tsbuildinfo` | 清理 TypeScript 增量缓存 | 成功 |
| 12 | `SERVER_PORT=18080 DB_PORT=5433 /usr/local/go/bin/go run ./cmd/server` | 启动后端服务供冒烟验证 | 成功，监听 `:18080` |
| 13 | `NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004` | 启动前端服务供冒烟验证 | 成功，监听 `http://localhost:3004` |
| 14 | `node <<'NODE' ... NODE` | Puppeteer 登录、创建文档、选择项目/文档模板/图表模板、生成 proposal 并检查证据面板 | 成功，截图 `/tmp/workbench-doc-trace-evidence.png` |
| 15 | `git status --short` | 检查当前工作区改动范围 | 成功，仅页面与本任务文档有改动 |
| 16 | `git diff --check` | 检查空白字符和补丁格式 | 成功 |
| 17 | `git diff --stat` | 查看改动规模 | 成功，页面新增 206 行 |
| 18 | `apply_patch` | 补齐验证文档、交付文档和命令记录 | 成功 |
| 19 | `git diff --check && git status --short && git diff --stat` | 提交前复查补丁格式、工作区范围和改动规模 | 成功 |
