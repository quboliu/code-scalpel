# 需求分析

## 背景

Cards 视图主题系统已经具备 UA 风格的主题菜单、preset、accent、heading font，并额外支持中文和高对比模式。但对照 UA 源码后确认，本地实现还没有完整的 UA theme engine：UA 会从 preset/accent 派生 `--color-*`、glass、glow、edge、kbd 等 CSS 变量，并统一应用给 dashboard。

## 目标

- 为 Cards 视图补齐 UA theme engine 的变量派生能力。
- 输出 UA 原生变量名：`--color-root`、`--color-accent`、`--glass-bg`、`--glow-accent`、`--color-edge`、`--kbd-bg` 等。
- 保留现有 `--ua-*` 变量，避免重写现有 Cards CSS。
- 继续保留本项目增强：中文主题名、高对比 preset、旧存储兼容。

## 非目标

- 不把主题全局污染到整个 Code Scalpel 应用。
- 不重写所有 Cards CSS 到 UA Tailwind class。
- 不移除当前高对比增强。

## 用户故事

用户切换 Cards 主题时，所有 UA 原生组件迁移过来的样式变量都可用，后续继续搬 UA 组件时不再需要逐个适配变量名。

## 输入输出

- 输入：`CardsThemeConfig`、active preset、active accent。
- 输出：Cards root 上的一组 scoped CSS custom properties。

## 影响范围

- Cards theme hook / shell / theme engine lib。
- Cards dashboard shell 测试。
- 不影响 map 视图和主站其他页面。

## 约束

- 本仓库是多页面应用，不能像 UA 独立 dashboard 那样直接无条件写 `document.documentElement`。
- 变量应 scoped 在 Cards root，保障宿主应用隔离。
- 现有主题菜单和本地存储行为不回退。

## 风险

- CSS 变量别名不完整会导致后续 UA 组件迁移时样式缺失。
- 如果 `data-theme` 语义改变，可能影响现有 light/contrast CSS override。

## 验收

- 单测覆盖 UA 原生变量和 `--ua-*` 别名同时存在。
- shell root style 包含派生变量。
- 现有 theme persistence 测试继续通过。
- `tsc`、lint、build 通过。
- 部署后真实 Cards 页面主题菜单可打开，root 上存在 UA theme engine 变量，console error 为 0。
