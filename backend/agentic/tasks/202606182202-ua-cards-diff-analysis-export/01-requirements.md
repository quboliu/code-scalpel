# 需求分析

## 背景

上一轮已完成 Cards Diff Overlay：可以根据变更文件计算 changed / affected 节点，并在图上高亮。UA 原生插件还提供 `formatDiffAnalysis`，用于把 diff 影响范围整理成 Markdown，给人或大模型阅读。

## 目标

- 在 Cards 导出菜单中新增 Diff Analysis Markdown。
- 复用当前 Cards Diff Overlay 结果，导出 changed components、affected components、affected layers、impacted relationships、unmapped files 和 risk assessment。
- 保持中英文文案完整。

## 非目标

- 不新增后端真实 diff 生成接口。
- 不修改 Diff Overlay 的图上高亮算法。
- 不引入大模型调用。

## 用户故事

- 作为代码审查者，我希望把当前变更影响范围导出为 Markdown，便于贴给大模型或审查记录。
- 作为项目维护者，我希望 Diff 高亮不仅能看，还能沉淀成可读说明。

## 影响范围

- Cards Diff 工具函数。
- Cards Export Menu。
- Cards Header 透传 overlay。
- 中英文 locale。
- 单测。

## 验收

- 无 diff 数据时导出菜单不展示或不启用 Diff Markdown。
- 有 diff 数据时导出菜单展示 Diff Markdown。
- 导出的 Markdown 包含 changed、affected、affected layers、impacted relationships、risk assessment。
- 单测、类型检查、lint、构建和真实浏览器验证通过。
