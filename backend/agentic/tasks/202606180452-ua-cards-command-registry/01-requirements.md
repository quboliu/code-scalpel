# 01 需求分析

## 背景

Cards 视图正在按 Understand Anything 的交互方式逐步补齐功能。上一切片已经把快捷键事实源统一到 `cardsShortcutRegistry`。当前命令面板虽然可用，但 action 列表仍内联在 `CardsGraphView`，后续继续补 Filter、Path、Export、Diff、Learn 等能力时，会让页面模块继续变浅、变大。

## 目标

- 把 Cards 命令面板 action 的定义、排序、分组、快捷键展示和本地化读取抽成独立 registry/builder。
- `CardsGraphView` 只提供运行环境和回调，不再直接手写完整 action 数组。
- 命令面板 UI 行为保持不变。
- 为 registry 增加测试，确保 action 顺序、分组、active 状态和 shortcut 文案稳定。

## 非目标

- 本切片不新增新的命令功能。
- 本切片不重做命令面板视觉样式。
- 本切片不接真实 Export / Diff 后端契约。

## 用户故事

- 作为使用 Cards 视图的用户，我希望命令面板行为保持稳定。
- 作为后续开发者，我希望添加一个命令时只修改命令 registry，而不是继续在页面模块里堆逻辑。
- 作为维护者，我希望命令、快捷键和帮助文案之间的关系有可测试的事实源。

## 输入输出

- 输入：Cards locale、当前 locale code、theme 状态、动作回调。
- 输出：`CardsCommandPaletteAction[]`，供 `CardsCommandPalette` 渲染。

## 影响范围

- `CardsGraphView`
- `CardsCommandPalette` 类型位置
- Cards registry/lib
- 单元测试
- UA parity matrix

## 约束

- 不改变现有用户可见命令列表和执行行为。
- 不引入新的全局状态库。
- 与上一切片 `cardsShortcutRegistry` 复用同一快捷键事实源。

## 风险

- 抽取时可能改变 action 顺序。
- 回调闭包如果建模不清，可能导致 theme active 状态或 locale 切换错误。
- 图标作为 ReactNode 时，registry 不能变成不可测试的大型 JSX 堆砌。

## 验收

- 命令面板仍可通过 `Ctrl + K` 打开。
- 搜索、过滤、路径、导出、适配视图、概览、帮助、语言、主题命令仍存在。
- Search 和 Help 命令的 shortcut 文案来自 `cardsShortcutRegistry`。
- 单测覆盖 action 构建结果。
- 真实 3000 页面冒烟通过，console error 为 0。
