# 05 交付总结与闭环

## 文档信息

- Task ID: 202606180015-ua-cards-state-hooks
- 需求标题: Cards 视图交互状态层拆分
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

把 Cards 视图的交互状态从 `CardsGraphView` 拆到本地 hooks：

- `useCardsNavigation`：active layer/package、选中节点、文件展开、节点点击和 reveal。
- `useCardsFilters`：筛选状态、筛选面板、active 判断和筛选更新。
- `useCardsSearch`：搜索 query、模式和打开状态。
- `useCardsPathFinder`：路径弹窗、路径结果和高亮集合。
- `useCardsCodeViewer`：代码查看 dock/modal 状态。
- `useCardsOnboarding`：帮助/onboarding 和 localStorage dismissed 状态。
- `useCardsTour`：guided tour 当前步骤。
- `useCardsKeyboardShortcuts`：Escape 与 `?` 快捷键。

`CardsGraphView` 保留图计算、React Flow 组装和弹窗挂载，主文件从 514 行降到 396 行。

### 2. 为什么这么改

后续要继续接入 Understand Anything 的完整搜索、详情、路径、浮层和快捷键能力。如果状态继续堆在主视图里，新增功能会不断扩大单文件复杂度。本轮先把交互状态边界定出来，后续可以在 hooks 上干净扩展。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 接入状态 hooks，移除旧内联状态和回调 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts` | 新增 | Cards 层级导航、选中、展开和 reveal 状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsFilters.ts` | 新增 | Cards 筛选状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsSearch.ts` | 新增 | Cards 搜索状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsPathFinder.ts` | 新增 | Cards 路径查找状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsCodeViewer.ts` | 新增 | Cards 代码查看状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding.ts` | 新增 | Cards onboarding 状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTour.ts` | 新增 | Cards guided tour 状态 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsKeyboardShortcuts.ts` | 新增 | Cards 快捷键状态管线 |
| `agentic/tasks/202606180015-ua-cards-state-hooks/*` | 新增 | 任务流程文档、验证记录和命令记录 |

### 4. 配置 / 接口 / 数据变更

- 配置变更：无。
- 接口变更：无。
- 数据变更：无。

### 5. 风险与回滚

回滚本任务提交并重新部署 frontend。

## 第二部分：闭环验收

### 6. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 抽取 navigation/filter/search/path/code/onboarding hooks | 完成 | 8 个本地 hooks 已接入 |
| 保持 Cards 核心行为 | 完成 | 搜索、筛选、路径、帮助、代码查看验证通过 |
| 保持 Map/Cards 切换 | 完成 | 真实浏览器验证通过 |
| 部署到 3000 | 完成 | `codescalpel-frontend` 已用新镜像重建启动 |

### 7. 验证证据汇总

- `git diff --check` 通过。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- `docker compose -f deployments/docker-compose.yml build frontend` 通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 已重启 3000 frontend。
- `curl -I ...graph?view=cards` 返回 HTTP 200。
- Puppeteer Cards 状态冒烟：筛选、路径、`?` 帮助、节点 drill、代码查看可用，console error 为 0。
- Puppeteer Map 切换：MapLibre canvas 出现，console error 为 0。

### 8. 最终结论

已闭环。Cards 交互状态层拆分完成并部署到 3000，当前行为保持可用，后续可以继续推进 Understand Anything 全量功能接入。
