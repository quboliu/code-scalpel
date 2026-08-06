# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一任务结束后工作区状态 | 成功，主分支干净 |
| 2 | `sed ... UA FileExplorer.tsx / CardsFilesPanel.tsx / CardsSidebar.tsx` | 对照 UA 与 Cards 文件浏览器实现 | 成功 |
| 3 | `rg ... cardsModel/locales/css` | 确认可复用数据结构、文案和样式位置 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180817` |
| 5 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 6 | `apply_patch` | 将 `CardsFilesPanel` 从扁平列表替换为树形文件浏览器 | 成功 |
| 7 | `apply_patch` | 修改 `CardsSidebar`，把 Files tab 接入 reveal 与 open code | 成功 |
| 8 | `apply_patch` | 增加文件树 CSS 与中英文文案 | 成功 |
| 9 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建验证 | 失败，Map 直接迭代不兼容当前 TS target |
| 10 | `apply_patch` | 将 `for...of dedupedFiles` 改为 `Array.from(dedupedFiles.entries())` | 成功 |
| 11 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建复验 | 成功，存在既有 lint warning |
| 12 | `git diff --check && git diff --stat` | 检查补丁格式和改动范围 | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 构建并部署 3000 frontend | 成功 |
| 14 | `docker system df` / `docker buildx du` / `df -h /` | 检查 Docker 与 root 分区占用 | 成功，Build Cache 偏高 |
| 15 | `docker builder prune --force --filter until=24h` | 尝试清理 24 小时前 BuildKit cache | 成功但释放 `0B` |
| 16 | `docker buildx prune --force --max-used-space 20GB` | 按容量上限清理 BuildKit cache | 成功，第一次释放约 `4.796GB` |
| 17 | `apply_patch` | 增加 folder `aria-expanded` 并调整单击/双击冲突处理 | 成功 |
| 18 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 最终本地生产构建验证 | 成功 |
| 19 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | 部署最终构建到 3000 | 成功，HTTP `200` |
| 20 | `frontend-verify` / Puppeteer 脚本 | 真实浏览器验证文件树、folder 展开、双击文件打开 Code Viewer、console error | 成功，Console errors `0` |
| 21 | `view_image /tmp/ua-cards-file-explorer-tree.png` | 查看验证截图 | 成功 |
| 22 | `docker system df` / `docker buildx prune --force --max-used-space 20GB` | 最终部署后再次压缩 build cache | 成功，释放约 `6.416GB`，未清理 volume |
| 23 | `apply_patch` | 补齐验证记录、交付总结和命令记录 | 成功 |
