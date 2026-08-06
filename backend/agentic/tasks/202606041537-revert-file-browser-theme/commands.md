# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` + `git status --short` + `git show --name-only --format=... 88ec9dc2` + `git rev-parse 88ec9dc2^` | 生成 task-id，确认工作区干净、上一任务提交文件和回退基准 | 成功，task-id 为 `202606041537-revert-file-browser-theme`，回退基准为 `977f28951721dad8a4a2940f84165cc4b04f6510` |
| 2 | `mkdir -p agentic/tasks/202606041537-revert-file-browser-theme` | 创建回退任务目录 | 成功 |
| 3 | `apply_patch` | 写入 `01-requirements.md`、`02-current-state.md`、`03-design.md` 和初始 `commands.md` | 成功 |
| 4 | `git restore --source=88ec9dc2^ -- CONTEXT.md ...` + `git rm web/app/src/components/file-browser/monaco-theme.ts` | 将功能相关文件恢复到上一任务提交前，并删除新增主题模块 | 成功 |
| 5 | `git status --short` + `git diff --stat` + `rg -n "code-scalpel-light|..."` + `rg -n "theme={theme === 'dark' ? 'vs-dark' : 'light'}|#007acc|..."` | 检查回退范围和关键旧行为是否恢复 | 成功，自定义主题名无命中，`monaco-viewer.tsx` 恢复默认 `light` / `vs-dark`，`#007acc` 状态栏恢复 |
| 6 | `Ctrl-C 3000 dev server` | 停止旧 dev server，避免构建时 `.next` 竞争 | 成功 |
| 7 | `rm -rf .next && npm run build` | 回退后前端生产构建验证 | 成功 |
| 8 | `ss -ltnp | rg ':3000\\b' || true` + `git diff --check` | 启动前确认 3000 空闲和 diff 格式 | 成功 |
| 9 | `NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev -- --hostname 0.0.0.0 --port 3000` | 按用户要求将回退后前端重新部署到 3000 | 成功，`http://localhost:3000` ready |
| 10 | `apply_patch` | 新增 `verify-reverted-file-browser.cjs` 回退专用截图验证脚本 | 成功 |
| 11 | `node agentic/tasks/202606041537-revert-file-browser-theme/verify-reverted-file-browser.cjs` | 真实 3000 页面回退冒烟：light/dark、状态栏、Monaco 默认主题、无自定义主题残留 | 成功，`CONSOLE_ERRORS: 0` |
| 12 | `view_image` | 人工复核回退后的浅色截图 | 成功，确认回到旧的浅色 Monaco + 蓝色状态栏 |
| 13 | `git status --short` + `git diff --stat` + `git diff --cached --stat` + `ss -ltnp | rg ':3000\\b'` | 提交前检查工作区、diff 范围和 3000 服务 | 成功，范围为回退文件、本任务目录和删除 `monaco-theme.ts`，3000 为当前 Next server |
| 14 | `apply_patch` | 收口交付文档，并补记最终检查/提交/推送命令 | 成功 |
| 15 | `git add ...` + `git commit -m "fix(file-browser): 回退代码文件浏览器主题改动" -m "task: 202606041537-revert-file-browser-theme"` | 提交回退改动 | 首次因已删除文件 pathspec 失败；改用 `git add -A` 后成功，提交 `6f5a8f23` |
| 16 | `NEXT_PUBLIC_API_URL=http://localhost:8080 npm run start -- --hostname 0.0.0.0 --port 3000` | 尝试将回退后前端以 production start 部署到 3000 | 失败，`.next` 被 dev server 重写后缺少 production build id |
| 17 | `npm run build` | 重新生成 production build | 成功 |
| 18 | `NEXT_PUBLIC_API_URL=http://localhost:8080 npm run start -- --hostname 0.0.0.0 --port 3000` | 再次启动 production server | 可启动，但 Next 提示项目为 `output: standalone`，应使用 `.next/standalone/server.js` |
| 19 | `find .next/standalone ...` + `sed -n ... next.config.js` + `ss -ltnp | rg ':3000\\b'` | 检查 standalone 产物、Next 配置和 3000 监听 | 成功，确认 `output: 'standalone'` |
| 20 | `Ctrl-C next start` + `cp -r .next/static .next/standalone/.next/static` + `cp -r public .next/standalone/public` | 准备 standalone 运行所需静态资源 | 成功 |
| 21 | `HOSTNAME=0.0.0.0 PORT=3000 NEXT_PUBLIC_API_URL=http://localhost:8080 node .next/standalone/server.js` | 按 standalone production 模式重新部署到 3000 | 成功，ready 约 41ms |
| 22 | `curl -sS -o /dev/null -w ...` | 量测主要路由 HTTP 响应时间，验证不再是 dev 编译模式 | 成功，`/workbench` 约 0.004s，`/tasks` 约 0.008s，`/files` 约 0.053s |
| 23 | `node agentic/tasks/.../verify-reverted-file-browser.cjs` | 在 standalone 3000 上复跑回退截图验证 | 成功，`CONSOLE_ERRORS: 0` |
| 24 | `apply_patch` | 更新验证和交付文档，记录 dev 部署导致延迟及 standalone 修复 | 成功 |
| 25 | `git push origin main` | 推送回退提交 | 成功，`main` 从 `eef3d00e` 推到 `5bd54c80`；远端提示仓库大小写新地址但推送成功 |
