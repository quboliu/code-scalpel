# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606190304` |
| 2 | `git status --short --branch` | 检查当前分支与脏文件 | 成功；在 `main`，存在两个无关脏文件，需避开 |
| 3 | `rg --files \| rg 'Cards(GraphView\|Header\|MobileControls\|Knowledge\|ViewTypes\|cardsViewTypes\|cards.*Types)'` | 定位 Cards 相关文件真实路径 | 成功；确认文件在 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/` |
| 4 | `rg "CardsDomainViewMode\|domainViewMode\|CardsKnowledge" -n` | 查找视图模式与 KnowledgeGraph 使用点 | 成功；确认 KnowledgeGraph 原型未接入主画布 |
| 5 | `sed -n '1,260p' .../CardsGraphView.tsx` | 阅读 Cards 主视图前半部分 | 成功 |
| 6 | `sed -n '560,760p' .../CardsGraphView.tsx` | 阅读主画布分支和移动抽屉接入点 | 成功 |
| 7 | `sed -n '1,260p' .../CardsHeader.tsx` | 阅读桌面 Header 视图切换实现 | 成功 |
| 8 | `sed -n '1,240p' .../CardsMobileControls.tsx` | 阅读移动抽屉视图切换实现 | 成功 |
| 9 | `sed -n '1,120p' .../cardsViewTypes.ts` | 阅读 Cards 视图模式与筛选类型 | 成功 |
| 10 | `sed -n '260,560p' .../CardsGraphView.tsx` | 阅读选择、过滤、可见图和 reveal 语义 | 成功 |
| 11 | `sed -n '1,220p' .../CardsKnowledgeGraphCanvas.tsx` | 阅读 KnowledgeGraph SVG 组件 props 与行为 | 成功 |
| 12 | `sed -n '1,220p' .../locales.ts` | 阅读 Cards i18n common 文案 | 成功 |
| 13 | `rg "structural\|domain\|knowledge" .../locales.ts -n` | 查找知识文案现状 | 成功；edge category 已有 knowledge，common 缺失 |
| 14 | `sed -n '500,540p' .../locales.ts` | 查看中文 edge category 文案 | 成功 |
| 15 | `sed -n '590,620p' .../locales.ts` | 查看英文 common 文案 | 成功 |
| 16 | `sed -n '1080,1105p' .../locales.ts` | 查看英文 edge category 文案 | 成功 |
| 17 | `sed -n '1,180p' .../ua-cards-mobile-controls.test.tsx` | 阅读移动抽屉现有测试 | 成功 |
| 18 | `multi_agent_v1.close_agent(019edeb1-de29-7ed1-a32d-880871939f90)` | 接收并关闭 UA KnowledgeGraph 源码调研子代理 | 成功；确认 UA 原生 `ViewMode` 包含 `knowledge`，但入口是数据驱动自动切换 |
| 19 | `sed -n ... CardsDashboardShell.tsx / CardsDomainGraphCanvas.tsx / ua-cards-parity-smoke.test.tsx` | 阅读 shell、domain canvas 和 parity smoke 测试，确认接入方式 | 成功 |
| 20 | `rg "CardsDomainViewMode" -n web/app/src` | 查找旧视图类型引用 | 成功；确认源码引用集中在 4 个文件 |
| 21 | `apply_patch` | 实施 Knowledge 三态视图入口、主画布接入、中英文文案和测试更新 | 成功 |
| 22 | `rg "CardsDomainViewMode\|domainViewMode\|onDomainViewModeChange" -n web/app/src` | 检查旧命名残留 | 成功；源码无残留 |
| 23 | `npm test -- src/__tests__/codesets/ua-cards-mobile-controls.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 跑目标测试 | 成功；3 个文件 / 6 个测试通过 |
| 24 | `npx tsc --noEmit` | TypeScript 静态检查 | 成功 |
| 25 | `npm run lint` | 前端 lint | 成功；仅仓库既有 warning |
| 26 | `scripts/deploy-frontend-cached.sh` | 构建并部署最新前端到 3000 | 成功；`codescalpel-frontend` 已重新创建并启动 |
| 27 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 按 skill 规则读取真实前端验证说明 | 成功 |
| 28 | `frontend-verify withPage` | 访问 live Cards 页面并点击 Knowledge | 失败；`cards-knowledge-canvas` 未出现 |
| 29 | `frontend-verify withPage + elementFromPoint` | 排查 live 点击失败根因 | 成功；确认 onboarding overlay 覆盖 Header，坐标点击命中 overlay |
| 30 | `frontend-verify withPage` | 关闭 onboarding 后验证 Knowledge 入口、canvas、节点点击和 console | 成功；1984 节点 / 4733 边，console error 为 0 |
| 31 | `view_image /tmp/ua-cards-knowledge-view-integration.png` | 人工检查 live 截图是否空白或严重错位 | 成功；知识图和侧栏可见 |
| 32 | `git add ...` | 暂存本任务文档和 Cards 相关改动，避开无关脏文件 | 成功 |
| 33 | `git diff --cached --stat` | 检查 staged 范围 | 成功；仅本任务文档和 Cards 相关文件 |
| 34 | `git diff --cached --check` | 检查 staged whitespace 问题 | 成功；无输出 |
