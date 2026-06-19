# 验证记录

## 计划

- 运行 Cards model 与 Project Overview panel focused tests。
- 能跑 build 则运行 web app build。

## 实际结果

- `npm ci`：成功安装 `web/app` 锁定依赖；npm audit 报告 31 个既有漏洞（1 low、12 moderate、18 high），未阻塞安装。
- `npm test -- src/__tests__/codesets/ua-cards-model.test.ts src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx`：通过，2 个测试文件、10 个测试用例全部通过。
- `npm run build`：第一次失败，原因是 `CardsProjectOverviewPanel.tsx` 中 `'count' in row` 让 `row.count` 被 TypeScript 收窄为 `unknown`，不能作为 ReactNode。
- 修复为显式 `Array<{ label: string; count?: number }>` 与 `row.count !== undefined` 后，重新运行 focused tests 通过。
- `npm run build`：最终通过。Next build 输出一批仓库既有 lint warning（React hooks 依赖、`img`、ARIA 等），不在本次 Cards 改动文件范围内。

## 症状级验证说明

本次改动覆盖的是 Project Overview 面板的数据接入与渲染路径，已用 React Testing Library 断言：

- 有 `model.project` 时展示真实项目名、描述、语言、框架和分析时间。
- 缺失 `model.project` 时继续展示原 `Code Scalpel Cards` 标题、统计摘要，并不显示框架或分析时间。

未启动浏览器冒烟；用户边界要求不碰 live smoke 脚本，本次以 focused component tests 与 Next build 作为最小必要验证。
