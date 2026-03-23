# 需求分析

## 文档信息

- Task ID: 202603231500-frontend-module-restructure
- 日期: 2026-03-23
- 级别: A 级（多模块重组）

## 需求背景

用户对当前前端模块的功能定位和组织结构不满意，需要重新梳理模块边界和功能归属，使每个模块的职责更清晰、功能不重叠。

## 目标

### 1. "智能分析"更名为"Agent卡组"

确认当前命名状态，确保所有位置统一使用"Agent卡组"命名。

### 2. 问答（Q&A）模块重新定位

- **定位**: 综合性 RAG 入口，集成文档检索、向量检索、知识图谱检索、LLM、召回、重排等
- **显示执行链路**: 清晰展示每次问答的检索链路和路径（哪些召回通道被使用、命中了什么、排序结果等）
- **固定链路为卡组**: 支持将某个问答的执行链路固定为一个功能卡组，添加到 Agent卡组模块
- **去除 Cypher 查询控制台**: 问答中如有 Cypher 查询控制台功能，应移除（与查询模块重叠）

### 3. 查询（Query）模块重新定位

- **定位**: 专门的 Text2Cypher 入口
- **交互**: 输入自然语言 → 生成 Cypher 语句 → 显示在 Cypher 控制台 → 用户点击执行
- **归属**: 融合到图谱模块下，作为子功能模块

### 4. 图谱模块统一

当前的图谱（Visualization）、图谱浏览（Explorer）、实体目录（Catalog）、查询（Query/Text2Cypher）、洞察（Insights）应统一为"图谱"模块下的子功能模块。

### 5. 代码分析功能归入 Agent卡组

代码分析（analysis）中的功能以卡组形式放在 Agent卡组模块下。

## 非目标

- 不修改后端 API
- 不修改数据库结构
- 不修改分析引擎逻辑

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` — 主导航标签
- `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` — 问答模块
- `web/app/src/app/(dashboard)/codesets/[id]/query/page.tsx` — 查询模块
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx` — Agent卡组模块
- `web/app/src/app/(dashboard)/codesets/[id]/analysis/page.tsx` — 代码分析模块
- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` — 图谱模块
- `web/app/src/app/(dashboard)/codesets/[id]/explorer/page.tsx` — 图谱浏览
- `web/app/src/app/(dashboard)/codesets/[id]/catalog/page.tsx` — 实体目录
- `web/app/src/app/(dashboard)/codesets/[id]/insights/page.tsx` — 洞察
- `web/app/src/components/graph-module-nav.tsx` — 图谱子模块导航
- `web/app/src/lib/i18n.tsx` — 国际化翻译

## 验收标准

1. 所有前端入口中"智能分析"已统一更名为"Agent卡组"
2. 问答模块显示完整执行链路（检索通道、命中结果、重排路径）
3. 问答模块支持"固定链路为卡组"操作，可将链路添加到 Agent卡组
4. 问答模块中不再包含 Cypher 查询控制台
5. 查询模块为纯 Text2Cypher 入口，融合在图谱模块子导航中
6. 图谱模块下统一包含：可视化、浏览、目录、Text2Cypher、洞察 五个子模块
7. 代码分析功能以卡组形式展示在 Agent卡组页面中
8. 所有中英文翻译同步更新
