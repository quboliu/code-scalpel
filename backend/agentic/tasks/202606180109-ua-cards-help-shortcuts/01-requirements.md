# 01 需求分析

## 文档信息

- Task ID: 202606180109-ua-cards-help-shortcuts
- 需求标题: Cards 帮助与快捷键面板
- 日期: 2026-06-18
- 负责人: Codex

## 1. 背景

Cards 视图当前有首次 onboarding，也有右上角问号按钮和 `?` 键入口。但这两个入口实际都打开 onboarding。onboarding 适合首次引导，不适合作为用户随时查阅的帮助和快捷键说明。对标 Understand Anything 时，需要一个常驻的帮助面板，清楚说明视图层级、常用操作和真实可用快捷键。

## 2. 目标与非目标

目标：

- 新增 Cards Help overlay。
- 右上角问号按钮和 `?` 键打开 Help overlay。
- Help overlay 内展示核心工作流、快捷键和关键功能入口说明。
- Help overlay 可通过 Escape、关闭按钮和背景点击关闭。
- Help overlay 可启动原 onboarding 导览。
- 保持中英文文案。

非目标：

- 本轮不新增复杂命令面板。
- 本轮不实现新的搜索算法或 AI 解释。
- 本轮不改变图布局。

## 3. 用户故事

1. 作为用户，我随时点击问号或按 `?`，能看到当前 Cards 视图怎么用。
2. 作为键盘用户，我能在帮助面板看到真实支持的快捷键。
3. 作为新用户，我能从帮助面板重新打开导览。

## 4. 输入输出

- 输入：Cards locale 和现有 onboarding 控制函数。
- 输出：一个可关闭的 Help overlay。

## 5. 影响范围

- Cards 主视图状态。
- Cards Header 帮助按钮。
- Cards keyboard shortcut hook。
- Cards locale 和 CSS。

## 6. 约束

- 不影响首次 onboarding 自动弹出逻辑。
- 不列出尚未实现的快捷键。
- 必须真实浏览器验证。

## 7. 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Help 与 onboarding 同时打开 | 遮挡混乱 | Help 启动导览前先关闭自身 |
| `?` 在输入框里触发 | 干扰搜索 | 快捷键 hook 忽略输入框/可编辑元素 |
| 文案过长 | 小屏溢出 | overlay body 滚动 |

## 8. 验收标准

- 点击问号按钮打开 Help overlay。
- 按 `?` 打开 Help overlay。
- Escape 关闭 Help overlay。
- Help overlay 可启动 onboarding。
- 构建、测试、部署、Puppeteer 冒烟通过。
