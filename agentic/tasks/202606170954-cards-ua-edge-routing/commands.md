# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... frontend-verify/SKILL.md` | 读取前端症状级验证 skill | 成功 |
| 2 | `date +%Y%m%d%H%M` / `git status --short --branch` / `git log -1 --oneline` | 确认任务 ID、分支和基线提交 | 成功，任务 ID `202606170954-cards-ua-edge-routing`，分支 `feat/graph-cards-view`，基线 `f64442e9` |
| 3 | `sed -n ... cardsMapLibre.ts` / `sed -n ... cards-model.test.ts` | 调研当前 edge routing 和测试 seam | 成功 |
| 4 | `apply_patch` | 创建本任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 5 | `apply_patch` | 实现 selected edge 共享主干、halo/core layer、隐藏背景边，并补充测试 | 成功 |
| 6 | `npm run test -- cards-model && npx tsc --noEmit --pretty false` | 验证 Cards 几何契约和类型 | 成功，6 个测试通过 |
| 7 | `npm run test -- geojson-api cards-model && npx tsc --noEmit --pretty false && npm run build` | 回归测试、类型检查和生产构建 | 成功；构建仅有既有 lint warning |
| 8 | `lsof -iTCP:3002 ...` / `ss -ltnp 'sport = :3002'` / `ps -ef | rg ...` | 排查 3002 监听进程 | 成功，发现旧 `next dev` 占用 3002 |
| 9 | `kill <旧 3002 next dev 进程>` | 停止旧预览服务 | 成功，3002 释放 |
| 10 | `HOSTNAME=0.0.0.0 PORT=3002 npm run start` | 启动 3002 生产预览 | 先因端口占用失败一次；清理旧进程后成功 |
| 11 | `curl .../graph?view=cards` | 确认 Cards 页面 HTTP 可达 | 成功，HTTP 200 |
| 12 | `NODE_PATH=... CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=<redacted> node - <<'NODE' ...` | 真实浏览器验证 Cards selected edge | 首次因 puppeteer 依赖路径失败；加 `NODE_PATH` 后成功 |
| 13 | `node - <<'NODE' ...` | 调试浏览器点击坐标 | 成功，确认 MapLibre 容器坐标需叠加 canvas `left/top` |
| 14 | `node - <<'NODE' ...` | 最终真实前端断言：背景边 0、点击后 halo/core 可见、console error 为 0 | 成功 |
| 15 | `view_image /tmp/cards-ua-edge-routing-final.png` / `view_image /tmp/cards-ua-edge-routing-central.png` | 查看最终截图和居中视觉验证截图 | 成功 |
| 16 | `apply_patch` | 更新验证和交付文档 | 成功 |
| 17 | `git diff --check` / `git diff --cached --check` | 提交前空白检查 | 成功 |
| 18 | `git add ...` / `git diff --cached --stat` / `git status --short --branch` | 暂存并核对提交范围 | 成功 |
| 19 | `git commit -m ...` | 创建任务提交 | 成功；随后为补齐命令记录执行 amend |
| 20 | `git push` | 推送 feature 分支 | 成功；GitHub 输出默认分支 Dependabot 漏洞提示，与本任务无关 |
| 21 | `git commit --amend --no-edit` / `git push --force-with-lease` | 将最终命令记录并入同一任务提交并更新远端 | 成功 |
