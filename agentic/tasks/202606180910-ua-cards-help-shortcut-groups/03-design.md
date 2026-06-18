# 设计方案

## 最终方案

- 在 `CardsHelpOverlay.tsx` 内按固定顺序 `general -> navigation -> tour -> view` 分组快捷键。
- 新增 `groupShortcuts(shortcuts, locale)` helper，将快捷键按固定 category 顺序分组，并从 locale 读取分组标题。
- 将快捷键区域改成 category block，每组内部保持现有快捷键行样式。
- locale `helpPanel` 新增：
  - `closeHint`
  - `shortcutCategories.general`
  - `shortcutCategories.navigation`
  - `shortcutCategories.tour`
  - `shortcutCategories.view`
- CSS 新增 `helpShortcutGroups`、`helpShortcutGroup`、`helpShortcutGroupTitle`。

## 验证方案

- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- 部署到 3000。
- `frontend-verify` 打开 HelpOverlay，确认分组文案存在且 console error 为 0。
