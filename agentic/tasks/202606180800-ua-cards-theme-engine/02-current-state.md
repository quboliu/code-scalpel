# 02 现状分析

## UA 原生实现

- `themes/types.ts` 定义 `ThemeConfig`、`ThemePreset`、`AccentSwatch`、`HeadingFont`。
- `themes/presets.ts` 提供 `dark-gold`、`dark-ocean`、`dark-forest`、`dark-rose`、`light-minimal` 等 preset。
- `themes/theme-engine.ts` 把 preset 和 accent 转成 CSS variables。
- `ThemeContext.tsx` 从 `localStorage` 读取 `ua-theme`，暴露 `setPreset`、`setAccent`、`setHeadingFont`。
- `ThemePicker.tsx` 菜单分三块：preset 列表、accent swatches、heading font。

## Cards 当前实现

- `useCardsTheme.ts` 只保存 `CardsTheme = dark | light | contrast`。
- `CardsDashboardShell` 只把 theme 放到 `data-theme`。
- `cards.module.css` 在 `.uaRoot` 和 `.uaRoot[data-theme="light|contrast"]` 中写死变量和局部覆盖。
- `CardsThemeMenu` 只显示三个主题条目，没有 swatches 或 font selector。
- `cardsCommandRegistry` 直接依赖 `CardsCommandTheme = dark | light | contrast`。

## 问题

- 主题模型太窄，后续继续对齐 UA 只能不断增加枚举和 CSS 分支。
- Theme menu 的交互形态不像 UA。
- accent 与 heading font 没有状态真源，无法和命令面板、header、localStorage 统一。

## 约束

- 当前大量样式已经通过 CSS module class 写好，不能为了一个切片大规模重写。
- 需要保留 `data-theme`，让现有 light/contrast 覆盖继续有效。
- 需要兼容旧 localStorage 值，避免用户已有 `dark/light/contrast` 配置失效。
