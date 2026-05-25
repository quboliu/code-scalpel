# 方案设计

## 变更点清单

### 1. 独立滚动

- 将 hasFramework 分支的两列容器设为视口剩余高度（`calc(100vh - 200px)`），使用固定高度
- 每列内部已有 `overflow-auto`，配合固定高度即可实现独立滚动
- 外层页面结构保持不变

### 2. 模板框架可编辑

- 将 `framework` 从 `useMemo` 改为 `useState`（`editableFramework`），初始值从 version 加载
- 左侧面板增加 编辑/预览 切换按钮
- 编辑模式下显示 `<textarea>`，预览模式下显示 `ReactMarkdown`
- `saveMutation` 中将 `framework` 替换为 `editableFramework`
- `handleRestore` 中同步恢复 framework

## 兼容性影响

- 无后端变更
- 保存格式不变（theme_config.framework）
- 非文档模板（mermaid 等）不受影响

## 回滚方案

- 前端单文件改动，git revert 即可
