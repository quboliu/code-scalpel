# 03 方案设计

## 文档信息

- Task ID: 202606172345-ua-cards-shell-state
- 需求标题: Cards 视图 UA Shell 与画布外壳继续拆分
- 日期: 2026-06-17
- 负责人: Codex

## 1. 设计目标

- 让 `CardsGraphView.tsx` 更接近 UA `DashboardContent` 的编排层。
- 将 Header、Breadcrumb、Graph Canvas、Onboarding 独立为可测试、可复用的 UI 模块。
- 不引入第二套状态真源，不改变现有行为。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接引入 Zustand store 并重写状态 | 向 UA `store.ts` 靠近 | 改动面大，行为回归风险高 | 否 |
| B | 只抽 Header/Breadcrumb/Canvas/Onboarding，状态仍留主文件 | 风险小，可验证，继续降低主文件复杂度 | 状态仍分散，需要下一切片继续 | 是 |
| C | 只抽 Header | 最小 | 画布外壳仍大，收益不足 | 否 |

## 3. 最终方案

新增模块：

- `CardsHeader.tsx`: 承载品牌、tabs、back、quick filters、FilterPanel、Export、Path、Language、Theme、Help。
- `CardsBreadcrumb.tsx`: 承载 project/layer/package 导航。
- `CardsGraphCanvas.tsx`: 承载 React Flow、Background、Controls、MiniMap、AutoFit、SelectedNodeFit、Graph Hint、Tour Floating。
- `CardsOnboardingOverlay.tsx`: 承载 onboarding 弹窗和键盘关闭逻辑。

`CardsGraphView.tsx` 保留：

- UI 状态。
- model → visible nodes/edges 派生。
- 行为 handler。
- 组合上述模块。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 抽 Header / Breadcrumb / Canvas / Onboarding | AFK | — | 1,2,3 | 构建 + 浏览器冒烟 |
| S-2 | 后续统一状态真源 | HITL | S-1 | 3 | 另立任务 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 新增 Cards shell/canvas 模块 | 行为保持式移动 |
| 文档 | 新增任务文档 | 按 AGENTS 工作流 |
| 部署 | 重建 frontend 到 3000 | 验证真实入口 |

## 6. 接口 / 数据结构 / 配置变更

- 后端接口：无。
- 数据结构：无。
- 配置：无。
- 前端内部 interface：新增组件 props。

## 7. 兼容性影响

- `/graph?view=cards` URL 不变。
- Map 默认视图不变。
- Docker Compose 配置不变。

## 8. 风险与回滚

- 风险：组件 props 漏传导致交互失效。
- 规避：构建 + 浏览器验证 Search/Filter/Path/Map 切换。
- 回滚：回滚本任务提交并重建 frontend。

## 9. 验证方案

- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- `docker compose -f deployments/docker-compose.yml build frontend`
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
- Puppeteer 打 3000 真实页面。
