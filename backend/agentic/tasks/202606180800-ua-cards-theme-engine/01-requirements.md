# 01 需求分析

## 背景

Cards 视图持续对标 Understand Anything。UA 原生主题能力由 `ThemeProvider`、`ThemePicker`、`presets` 和 `theme-engine` 组成，用户可选择主题 preset、accent 色和 heading font。当前 Cards 只有 `dark / light / contrast` 三个固定枚举，通过 `data-theme` 和 CSS 覆盖实现，缺少 UA 的 preset + swatch + heading font 交互。

## 目标

- 将 Cards 主题状态从单一枚举升级为接近 UA 的配置对象。
- Theme menu 展示 UA 风格的主题 preset、accent swatches、heading font 选项。
- 通过 CSS variables 把主题配置作用到 Cards 根节点，保持现有暗色默认观感。
- 保留现有命令面板里的深色、浅色、对比增强主题入口，避免破坏已有快捷操作。

## 非目标

- 不一次性迁移全部 CSS 到 UA 变量体系。
- 不引入 UA 的 React Context 原样实现；Cards 仍使用现有 Next/组件状态结构。
- 不改变图谱数据、节点布局、边线或侧栏内容。

## 用户故事

- 作为 Cards 用户，我希望像 UA 一样选择不同主题、强调色和标题字体，以便按自己的阅读偏好调整视图。
- 作为维护者，我希望主题能力有清晰配置模型，而不是继续堆更多 `data-theme` 分支。

## 影响范围

- `components/hooks/useCardsTheme.ts`
- `components/CardsThemeMenu.tsx`
- `components/CardsDashboardShell.tsx`
- `components/CardsHeader.tsx`
- `components/CardsGraphView.tsx`
- `lib/cardsCommandRegistry.tsx`
- `lib/locales.ts`
- `cards.module.css`

## 验收标准

- Theme menu 能显示多个 preset、accent swatches 和 heading font 选项。
- 点击 preset/accent/font 后，Cards 根节点 CSS variables 发生变化并持久化到 localStorage。
- 命令面板中的深色、浅色、对比增强主题仍可工作。
- 前端生产构建通过。
- 部署到 `3000` 后，真实浏览器验证 theme menu 打开、切换 preset/accent/font，Console errors 为 `0`。
