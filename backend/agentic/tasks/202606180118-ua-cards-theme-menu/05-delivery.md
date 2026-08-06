# 05 交付总结与闭环

## 文档信息

- Task ID: 202606180118-ua-cards-theme-menu
- 需求标题: Cards 主题菜单与持久化
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

- 新增 `useCardsTheme`，负责 Cards 主题状态和 `localStorage` 持久化。
- 新增 `CardsThemeMenu`，提供深色、浅色、对比增强三个主题选项。
- `CardsGraphView` root 增加 `data-theme`，用 React state 驱动主题。
- `CardsHeader` 移除无效 `onToggleTheme`，改为主题菜单。
- `cards.module.css` 增加 light/contrast 主题变量和菜单样式。
- 补齐中英文主题菜单文案。

### 2. 为什么这么改

旧月亮按钮 toggle 的 `ua-cards-alt-theme` 没有任何 CSS 消费，本质是无效交互。主题必须有可见状态、可选项和持久化，才能成为 UA 式工具栏里的真实功能。本轮用 Cards root 的 `data-theme` + CSS 变量解决，避免影响 Map 或全局页面。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTheme.ts` | 新增 | Cards 主题状态与持久化 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsThemeMenu.tsx` | 新增 | 主题选择菜单 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | root `data-theme` 与 Header 接线 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx` | 修改 | 替换无效月亮按钮为主题菜单 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts` | 修改 | 增加中英文主题菜单文案 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css` | 修改 | 增加主题变量和主题菜单样式 |
| `agentic/tasks/202606180118-ua-cards-theme-menu/*` | 新增 | 任务分析、设计、验证和交付文档 |

### 4. 配置 / 接口 / 数据变更

- 配置变更：无。
- 接口变更：无。
- 数据变更：无持久化结构变更；仅使用浏览器 `localStorage`。

### 5. 风险与回滚

回滚本任务提交并重新部署 frontend。

## 第二部分：闭环验收

### 6. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 删除无效主题 toggle | 完成 | Header 不再使用 `ua-cards-alt-theme` |
| 主题菜单 | 完成 | 提供 dark/light/contrast 三个选项 |
| 主题变量 | 完成 | Cards root 使用 `data-theme` 覆写 CSS 变量 |
| 主题持久化 | 完成 | reload 后保持 `light` |
| 部署验证 | 完成 | 已部署 3000 并完成 Puppeteer 冒烟 |

### 7. 验证证据汇总

- `git diff --check` 通过。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- Docker frontend 构建和重启成功。
- 3000 Cards 页面 HTTP 200。
- Puppeteer 验证主题菜单、浅色主题、reload 持久化、对比增强和 Map 回归，console error 为 0。

### 8. 最终结论

本任务已闭环。Cards 主题入口现在是实际可用的菜单，并具备状态、持久化和多主题变量；后续如果要继续对标 UA 的更细粒度外观设置，可直接扩展 `CardsThemeMenu` 和 `useCardsTheme`。
