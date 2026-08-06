# 03 方案设计

## 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 原样复制 UA `ThemeProvider` 和 Tailwind class | 源码接近 UA | 与当前 CSS module/Next 状态体系不匹配 | 不采用 |
| B | 只给现有菜单补几个按钮 | 改动小 | 继续保持窄枚举，无法支撑后续主题能力 | 不采用 |
| C | 在 Cards 内建立 UA-like theme model，并通过 CSS variables 应用到 `uaRoot` | 架构干净，可兼容现有 CSS，后续可继续扩展 | 改动文件较多 | 采用 |

## 最终方案

- 在 `useCardsTheme.ts` 内定义：
  - `CardsThemePresetId`
  - `CardsHeadingFont`
  - `CardsAccentSwatch`
  - `CardsThemePreset`
  - `CardsThemeConfig`
- 提供 UA-like preset 列表和 `useCardsTheme()`：
  - 读取新 storage key。
  - 兼容旧 `dark/light/contrast` 字符串。
  - 暴露 `themeConfig`、`activePreset`、`activeAccent`、`setPreset`、`setAccent`、`setHeadingFont`、`setThemeMode`。
- `CardsDashboardShell`：
  - 继续设置 `data-theme`。
  - 增加 inline CSS variables，例如 `--cards-root`、`--cards-surface`、`--cards-accent`、`--cards-heading-font`。
- `CardsThemeMenu`：
  - 对齐 UA 结构，分为 preset、accent、heading font。
  - 保留现有 `data-testid`，新增 swatch/font 测试钩子。
- `cardsCommandRegistry`：
  - 保持 `theme-dark/light/contrast` 命令。
  - 命令内部调用 `setThemeMode`，映射到默认 preset。
- `cards.module.css`：
  - `.uaRoot` 使用 CSS variables 初始化核心颜色和字体。
  - 既有 light/contrast 分支保留，减少回归风险。

## 兼容性

- 旧 localStorage 值：
  - `dark` -> `dark-gold`
  - `light` -> `light-minimal`
  - `contrast` -> `high-contrast`
- 命令面板主题入口语义不变。
- 默认仍为暗色 UA 风格。

## 验证方案

- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 3000 frontend。
- 真实浏览器：
  - 打开 theme menu。
  - 确认 preset、accent、heading font 控件存在。
  - 点击 `dark-ocean` preset、`teal` accent、`mono` font。
  - 读取 `ua-cards-dashboard-shell` 的 CSS variables 与 localStorage。
  - Console errors 为 `0`。
