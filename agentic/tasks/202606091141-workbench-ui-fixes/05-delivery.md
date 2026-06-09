# 05 交付 — Workbench UI 两处修复（来自截图 PixPin_2026-06-09_23-21-31）

## 问题1：大屏 bucket 树左侧空白
- 根因（puppeteer 2560 量化）：/workbench 首页/code 子页未被 isFullWidthPath 识别，落到默认
  `<main>` 的 `mx-auto max-w-[1440px]` 居中分支 → 大屏上 aside.x=600（左 600px margin=空白）。
  而 draw/doc 已全宽。bucket 侧栏在所有 /workbench/* 常驻。
- 修复：immersive-mode.tsx isFullWidthPath 加 `segments.includes('workbench')`——整个 Workbench
  IDE 外壳全宽。
- 验证：修复后 aside.x 600→8、main 居中1440→全宽2560，0 console error，截图空白消失。

## 问题2：收起按钮图标丑（全局替换）
- PanelLeftClose/Open + PanelRightClose/Open（boxy 面板图标）→ 简约双 chevron，方向语义正确：
  左板 collapse=ChevronsLeft/expand=ChevronsRight；右板 collapse=ChevronsRight/expand=ChevronsLeft。
- 5 文件：BucketExplorer / workbench-layout / codesets-page / AIChat / ResizableShell。
- 验证：tsc 通过、无 Panel* 残留、截图新图标渲染正常。

## 闭环
两处 live 验证（192.168.67.3:3000，2560 大屏视口）通过。注：图标 subagent 中途 API
socket error 死掉只改 2/5 文件且未 commit，host 弃用其 worktree、亲自完成 5 文件（再证小任务
委托也有失败开销）。
