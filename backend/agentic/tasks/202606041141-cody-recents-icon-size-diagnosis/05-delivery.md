# 05 交付总结与闭环

- Task ID: 202606041141-cody-recents-icon-size-diagnosis
- 日期: 2026-06-04

本次是纯诊断任务，未修改业务代码。截图 `PixPin_2026-06-04_23-40-14` 中圈出的 Cody fullscreen 左侧 Recents 图标大小不一，根因是 `web/app/src/components/cody/Cody.tsx` 的会话列表里 `MessageSquare` 只设置了 `h-4 w-4`，没有设置 `shrink-0`；在 `flex items-center gap-2` 行内，长标题文本和 SVG 都允许 `flex-shrink: 1`，当标题很长时浏览器会把 SVG 横向压窄。真实 3000 DOM 量测确认同一图标高度均为 16px，但宽度随标题长度变化，例如短标题为 16px，长标题可被压到 6.72px、8.27px、10.41px。建议修复是在两处 Recents 列表中给 `MessageSquare` 加 `shrink-0`，并让标题容器按 `min-w-0 flex-1 truncate` 收缩。
