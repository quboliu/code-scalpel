# 需求分析

## 背景

Cards Diff 已具备图上高亮与 Markdown 导出能力，但用户需要在页面内直接看到差异影响摘要，而不是每次都导出文件。

## 目标

- 在 Cards 右侧概览信息面板展示 Diff 摘要。
- 摘要展示 changed、affected、impacted relations、unmapped files 等关键指标。
- 展示变更文件与受影响架构层，帮助用户理解图上红/黄高亮的含义。

## 非目标

- 不新增后端 diff 生成。
- 不做完整 Diff Analysis 文档预览。
- 不修改节点高亮算法。

## 验收

- 有 diff 数据时，右侧概览面板出现 Diff 摘要卡。
- 无 diff 数据时，右侧概览不出现该卡。
- 单测、类型检查、lint、构建、真实浏览器验证通过。
