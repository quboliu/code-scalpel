# 命令与工具记录

## 文档信息

- Task ID: 202605140555-files-editor-height-fix
- 日期: 2026-05-14

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read `errors/image.png` | 看用户截图，确认症状（编辑器塌缩成顶部一条） | ✅ |
| 2 | Read `files/page.tsx` / codeset `layout.tsx` / `(dashboard)/layout.tsx` / `immersive-mode.tsx` | 追高度链，定位断点 | ✅ 定位到 ImmersiveLayout.FULL_WIDTH_PATTERNS |
| 3 | Edit `immersive-mode.tsx` | 改为按路径段匹配 `isFullWidthPath` | ✅ |
| 4 | `npx tsc --noEmit` | 类型检查 | ✅ Exit 0 |
| 5 | `node /tmp/files-height-probe.mjs`（CDP，自写） | 实测 Files 编辑器高度 | ✅ Monaco 555px / 视口 813px，状态栏贴底 |
