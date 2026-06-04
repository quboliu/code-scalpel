# 01 需求分析

- Task ID: 202606041215-fix-cody-recents-icon-size
- 需求标题: 修复 Cody 最近会话图标大小不一
- 日期: 2026-06-04
- 负责人: Codex

用户确认上一轮诊断后要求修复 Cody fullscreen 左侧 Recents 列表图标宽度被长标题挤压的问题。目标是让所有最近会话图标保持一致的 16px 正方形尺寸，标题过长时只截断文字，不压缩图标。非目标：不调整 Cody 信息架构、不改会话数据、不改其它 sidebar。

验收标准：真实 3000 页面中 Recents 列表所有 `MessageSquare` 图标的 DOM bounding box 宽高均为 16px；Cody 浏览器冒烟无 console error；前端类型检查通过。
