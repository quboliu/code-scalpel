# 需求分析

## 文档信息

- Task ID: `202604031000-file-browser-theme-fix`
- 任务级别: A 级
- 日期: 2026-04-03

## 需求背景

文件浏览器 IDE 的深色/浅色主题切换只影响 Monaco Editor 代码区域，其他所有 UI 组件（tab-bar、activity-bar、status-bar、file-tree、breadcrumb、symbol-outline、search-panel、references-panel、command-palette、analysis-view 等）全部硬编码深色值，切换为浅色主题时视觉不一致。

## 目标

使主题切换影响整个 IDE 界面，所有组件随 `codeTheme` 联动切换深浅色。

## 验收标准

1. 切换为 light 主题时，所有面板、侧栏、标签页、状态栏、命令面板等均呈现浅色风格
2. 切换为 dark 主题时恢复深色风格
3. `npm run build` 通过
