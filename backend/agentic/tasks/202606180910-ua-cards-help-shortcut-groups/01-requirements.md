# Cards Help 快捷键分组对标需求

## 背景

UA 原生 `KeyboardShortcutsHelp` 会按 General、Navigation、Tour、View 分组展示快捷键，并在 help 弹层中给出关闭提示。当前 Cards HelpOverlay 已有快捷键列表，但仍是 flat list，不像 UA 原生结构。

## 目标

- 将 Cards HelpOverlay 的快捷键列表改为按 category 分组。
- 保留当前帮助面板里的阅读路径、工具入口和启动导览按钮。
- 补齐中英文 category 文案和关闭提示。

## 非目标

- 不新增快捷键定义。
- 不改快捷键实际触发逻辑。
- 不改 command palette。

## 验收标准

- HelpOverlay 中快捷键按 General / Navigation / Tour / View 分组显示。
- 中英文文案完整。
- 点击 `?` 或 Help 打开后可看到分组。
- 构建、部署和浏览器验证通过。
