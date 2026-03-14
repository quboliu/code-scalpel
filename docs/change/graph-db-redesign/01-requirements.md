# 需求分析

## 背景
图数据库模块当前 3/5 个子页面使用 iframe 嵌入，体验差。需要全面重写为原生实现的专业图数据库平台。

## 目标
1. 移除所有 iframe，全部改为原生 API 调用 + 原生 UI
2. Explorer：原生 Cypher 查询 + 结果表格（非 G6 图可视化，那个保留在 codesets 的 graph 页面）
3. Catalog：实体类型浏览 + 搜索 + 详情面板
4. Query：增强查询控制台（已有基础，需要优化）
5. QA：原生自然语言问答界面
6. Insights：增强洞察面板

## 验收标准
- 零 iframe
- 所有 API 直接调用
- npm run build 无错误
