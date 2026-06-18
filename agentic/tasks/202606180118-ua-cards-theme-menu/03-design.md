# 03 方案设计

## 文档信息

- Task ID: 202606180118-ua-cards-theme-menu
- 需求标题: Cards 主题菜单与持久化
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 删除无效 `documentElement` class toggle。
- 建立 Cards 内部主题状态。
- 用 CSS 变量低风险切换主题。

## 2. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 修复旧 class toggle | 改动少 | 仍无状态、无菜单、无持久化 | 否 |
| B | 新增 `CardsThemeMenu` + `useCardsTheme` | 边界清晰，可扩展 | 需要新增 hook、组件和 CSS | 是 |
| C | 接入全局 app 主题系统 | 统一 | 本轮过重，可能影响 Map 和其他页面 | 否 |

## 3. 最终方案

- 新增 `CardsThemeMenu`：
  - 显示三种主题。
  - 当前主题显示 check。
  - 外点击和 Escape 关闭。
- 新增 `useCardsTheme`：
  - 从 `localStorage` 读取主题。
  - 写入 `localStorage`。
  - fallback 为 `dark`。
- `CardsGraphView` root 增加 `data-theme={theme}`。
- `CardsHeader` 接收 `theme` 和 `onThemeChange`，不再接收 `onToggleTheme`。
- CSS 在 `.uaRoot[data-theme="light"]` 和 `.uaRoot[data-theme="contrast"]` 覆写变量。

## 4. 主题定义

| id | 用途 | 视觉原则 |
| --- | --- | --- |
| `dark` | 默认 | 保留当前 UA 风格 |
| `light` | 明亮环境 | 浅灰底、深文字、青绿色 accent |
| `contrast` | 高对比 | 深底、亮文字、绿色 accent |

## 5. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 theme hook 和菜单 | AFK | — | 1,2 | TypeScript 构建 |
| S-2 | CSS 变量主题化 | AFK | S-1 | 2 | 浏览器截图 |
| S-3 | 持久化验证 | AFK | S-2 | 3 | Puppeteer reload 验证 |

## 6. 变更点

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 代码 | `CardsThemeMenu.tsx` | 主题菜单 |
| 代码 | `useCardsTheme.ts` | 主题状态与持久化 |
| 代码 | `CardsGraphView.tsx` | root data-theme |
| 代码 | `CardsHeader.tsx` | 使用主题菜单 |
| 文案 | `locales.ts` | 主题菜单文案 |
| 样式 | `cards.module.css` | 主题变量和菜单样式 |

## 7. 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend build/up
- Puppeteer：
  - 打开主题菜单。
  - 选择 `light`，确认 `data-theme=light`。
  - reload 后仍为 `light`。
  - 选择 `contrast`，确认 `data-theme=contrast`。
  - 截图。
  - Map 切换回归。
