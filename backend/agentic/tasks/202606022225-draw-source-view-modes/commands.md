# commands

task: 202606022225-draw-source-view-modes

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read PixPin_2026-06-03_09-53-06.png | 看 doc 三态切换条参考 | 确认 Live Preview/Source/Reading |
| 2 | find / grep draw + doc 组件 | 摸清 draw/doc 架构 | DrawShell/CanvasArea/ResizableShell/DocCanvas |
| 3 | 改 i18n.tsx | 加 workbench.draw.view.* 文案 (en+zh) | 5 键 ×2 locale |
| 4 | 改 CodeEditorPanel.tsx | 加 readOnly + showHeader | done |
| 5 | 改 useLayoutPersistence.ts | 加 setCollapsed 幂等设值 | done |
| 6 | 改 ResizableShell.tsx | AIChat 移右 + 折叠轨右边缘 | done |
| 7 | 改 CanvasArea.tsx | 三态切换条 + 主区分发 + Split | done |
| 8 | 改 FloatingSourcePanel.tsx | canvas 专用改只读 | done |
| 9 | 改 AIChat.tsx | 折叠图标 PanelLeftClose→PanelRightClose | done |
| 10 | 改 DrawShell.tsx | viewMode 状态/持久 + 左右交换 + Split 自动收起 + Source 按钮条件 | done |
| 11 | `docker compose build frontend` ×3 | next build 类型检查 + 镜像（含工具栏溢出修复重建） | exit 0 |
| 12 | `up -d --no-deps frontend` | recreate（不碰后端/DB） | Up 200 |
| 13 | curl auth/login | 取真实 token（凭证走 shell 替换不落盘） | 327 字符 JWT |
| 14 | `verify_draw_view_modes.cjs` | 三态/Split/记忆/AIChat 右/0 error | 全绿；reload monaco:true |
| 15 | `shot_draw.cjs` | Preview/Source/Split 截图 | 布局正确 |
| 16 | `probe_cdn.cjs` / `probe_monaco*.cjs` / 查 CSP 头 | Monaco 假阴性取证 | CDN 可达+无 CSP，时序假阴性 |
