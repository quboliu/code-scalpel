# 05 交付总结

本切片完成 Cards 快捷键事实源统一：新增 `cardsShortcutRegistry`，让真实键盘监听、帮助面板和命令面板快捷键展示共用同一套定义。

实施内容：

- 新增 `cardsShortcutRegistry.ts`，定义 `Escape`、`Ctrl/Cmd + K`、`/`、`?` 的匹配、格式化、平台差异和输入框保护逻辑。
- `useCardsKeyboardShortcuts` 改为读取 registry，不再手写按键判断。
- `CardsHelpOverlay` 改为接收 registry 生成的 shortcut rows。
- `CardsGraphView` 的命令面板 action shortcut 文案改为读取 registry。
- `locales.ts` 补齐中英文快捷键说明。
- 新增 `ua-cards-shortcut-registry.test.tsx`，覆盖格式化、事件匹配、输入目标判断、帮助面板渲染。
- 更新 UA parity matrix，将 `KeyboardShortcutsHelp.tsx + hook` 标记为基础 registry 已完成。

验证结论：

- 单测通过：4 个测试文件、10 个测试。
- Next build 通过。
- Docker frontend 镜像构建通过并已部署到 3000。
- 真实浏览器验证通过：`/`、`Ctrl + K`、`?`、`Escape` 路径可用，帮助面板文案与快捷键来自统一注册表，console error 为 0。

闭环结论：本需求已完成并部署到 3000。后续可在同一 registry 上继续扩展 UA 的更多快捷键分组，例如 Path Finder、Filter、Diff、Export。
