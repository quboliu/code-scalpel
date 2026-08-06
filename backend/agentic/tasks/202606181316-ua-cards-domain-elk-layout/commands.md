# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606181316` |
| 2 | `rg -n "elk|ELK|dagre|layout" web/app/package.json web/app/src -S` / `sed -n ...UA layout.ts` / `sed -n ...UA elk-layout.ts` / `cat web/app/package.json` | 确认本地 ELK 依赖和 UA ELK 实现 | 成功 |
| 3 | `find web/app/node_modules/elkjs ...` | 确认 elkjs 类型定义 | 成功，存在 `elk.bundled.d.ts` |
| 4 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令记录 | 成功 |
| 5 | `sed -n ...elk.bundled.d.ts` / `sed -n ...ua-cards-domain-mode.test.ts` / `sed -n ...CardsDomainGraphCanvas.tsx` | 阅读 ELK 类型、本地测试和领域画布 | 成功 |
| 6 | `rg -n "loading|..." cards.module.css` / `sed -n ...cards.module.css` / `rg -n "loading..." locales.ts` | 查找可复用 loading 样式和文案 | 成功 |
| 7 | `apply_patch` | 新增 `cardsDomainElkLayout.ts`，接入领域画布异步布局，扩展单测 | 成功 |
| 8 | `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts` / `npx tsc --noEmit` | 验证 ELK adapter 和类型 | 成功，2 个测试通过，类型检查通过 |
| 9 | `npm run build` | 前端生产构建 | 成功，仅有仓库既有 warning |
| 10 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 部署 3000 frontend | 成功；Docker build 重新执行 `npm ci`，有 Node engine/audit warning，但镜像构建和容器启动成功 |
| 11 | `docker compose -f deployments/docker-compose.yml ps frontend` / `curl -I ...graph?view=cards` | 检查 frontend 容器和 Cards 路由 | 成功，容器 `Up`，HTTP 200 |
| 12 | `frontend-verify withPage` | 真实浏览器验证领域总览、单击、双击详情、返回、截图、console error | 成功，console error 为 0 |
| 13 | `view_image /tmp/ua-cards-domain-elk-layout.png` | 查看 ELK 布局截图 | 成功 |
| 14 | `sed -n ...commands.md` / `git status --short --branch` / `git diff --stat` | 补文档前检查变更范围 | 成功，工作区仅本任务相关变更 |
| 15 | `apply_patch` | 补齐验证记录、交付总结和命令记录 | 成功 |
| 16 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 提交前检查 | 成功，无空白错误，工作区仅本任务相关变更 |
| 17 | `git add ...` / `git commit -m "feat(graph): 接入 Cards 领域 ELK 布局" -m "task: 202606181316-ua-cards-domain-elk-layout"` | 提交本任务 | 成功 |
| 18 | `git push origin main` / `git status --short --branch` | 推送到远端 main 并确认同步 | 成功 |
