# 需求分析

- Task ID: 202605242345-space-padding-default-160
- 日期: 2026-05-24
- 等级: S 级（2 个常量改动）

用户继续微调：默认页边距从 100px → **160px**。范围 0-300 保持不变。

变更点：

- `EditorPaddingControl.tsx`：`defaultValue` 100 → 160
- `SpaceShell.tsx`：`EDITOR_PADDING_X_DEFAULT` 100 → 160

验收：清空 localStorage 后浏览器进入 markdown 文件，toolbar 显示"边距 160px"，编辑器单侧 padding 160px。
