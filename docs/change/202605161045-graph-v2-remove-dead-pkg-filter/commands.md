# 命令与工具记录

## 文档信息

- Task ID: 202605161045-graph-v2-remove-dead-pkg-filter
- 日期: 2026-05-16

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -rn 'PACKAGES\|点击过滤\|click to filter'` | 定位 dead UI | ✅ 命中 ProjectOverview.tsx |
| 2 | 读 ProjectOverview.tsx 全文 + grep ProjectOverview/onSelectPackage in V2GraphPage.tsx | 根因定位 | ✅ V2GraphPage.tsx:774 显式空 lambda |
| 3 | Edit ProjectOverview.tsx ×3 | 删 section / 删 prop / sub 改可选 | ✅ |
| 4 | Edit V2GraphPage.tsx ×1 | 删 onSelectPackage prop 传递 | ✅ |
| 5 | `./node_modules/.bin/next build` | 类型/lint | ✅ ✓ Compiled successfully |
