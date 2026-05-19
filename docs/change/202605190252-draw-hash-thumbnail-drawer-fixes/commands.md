# 命令与工具记录

## 文档信息

- Task ID: 202605190252-draw-hash-thumbnail-drawer-fixes
- 日期: 2026-05-19

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | task-id | ✅ 202605190252 |
| 2 | grep DrawShell / DiagramCard / GraphRenderer 现状 | 定位代码位置 | ✅ |
| 3 | Edit DrawShell.tsx 加 hash useEffect | A | ✅ |
| 4 | Edit DiagramCard.tsx 加 RENDERABLE_ENGINES + canRender 分支 | B | ✅ |
| 5 | Edit DiagramDetailDrawer.tsx 右栏加 GraphRenderer | C | ✅ |
| 6 | docker compose build frontend | 重建 image | ✅ |
| 7 | docker compose up -d --force-recreate frontend | 重启 | ✅ |
| 8 | curl /draw /diagram-sets /diagram-sets/<uuid> | SSR sanity | ✅ 全 200 |
| 9 | docker create + cp .next + grep load-diagram | 验证 A 编入 | ✅ 命中 3 个 chunk |
| 10 | git commit A / B / C 拆 3 个 commit | 落地 | ✅ |
| 11 | Write 04 / 05 / commands.md | 闭环 | ✅ |
| 12 | git push | 推送 | 待执行 |
