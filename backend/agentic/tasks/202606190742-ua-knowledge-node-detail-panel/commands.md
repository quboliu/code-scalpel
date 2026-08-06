# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间戳 | 成功，`202606190742` |
| 2 | `git status --short --branch` | 确认主分支和工作区状态 | 成功，仅有两个既有无关脏文件 |
| 3 | `sed -n ... cardsKnowledgeGraph.ts CardsSidebar.tsx` | 阅读 Knowledge 类型与 sidebar 接线 | 成功 |
| 4 | `rg -n "knowledgeSelection|cards-knowledge-canvas|visibleNodeIds" web/app/src/app/(dashboard)/codesets/[id]/graph/cards` | 排查 Knowledge 节点选中与结构图选中状态共享边界 | 成功，发现结构图可见节点清理逻辑会影响 Knowledge 原生节点 |
| 5 | `cd web/app && npm test -- ua-cards-knowledge-native-adapter.test.ts ua-cards-knowledge-info-panel.test.tsx` | 跑 Knowledge adapter 与详情面板单测 | 首次因 jest-dom matcher 与重复文本断言失败，修正测试断言后通过 |
| 6 | `cd web/app && npm run build` | 构建前端并做类型检查 | 成功，仅有既有 lint warning |
| 7 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重新构建并部署 3000 前端 | 成功，`codescalpel-frontend` 已重启 |
| 8 | `frontend-verify` Puppeteer 脚本 | 真实页面验证 Knowledge profile-card 点击后详情面板展示 | 首次失败，原因是验证脚本误写 onboarding localStorage 值为 `true`，引导层遮住画布 |
| 9 | `sed -n ... useCardsOnboarding.ts CardsOnboardingOverlay.tsx` | 确认 Cards onboarding 关闭标记和值 | 成功，关闭标记必须为 `ua-cards-onboarding-dismissed=1` |
| 10 | `frontend-verify` Puppeteer 脚本（`ua-cards-onboarding-dismissed=1`） | 真实页面复验 Knowledge 节点详情面板 | 成功，节点 `data-selected=true`，面板出现，路径与摘录展示，console error 为 0 |
