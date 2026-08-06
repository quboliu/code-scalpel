# 现状分析

## 文档信息

- Task ID: 202603231500-frontend-module-restructure
- 日期: 2026-03-23

## 当前模块结构

### 主导航标签（layout.tsx）

当前 `codesets/[id]/layout.tsx` 定义了 8 个顶层标签：

| 标签 | 路由 | 图标 | 备注 |
|------|------|------|------|
| 概览 | `/` | LayoutDashboard | 项目总览 |
| 上传 | `/upload` | UploadCloud | 源码上传 |
| 图谱 | `/graph` | GitBranch | 子路由: explorer, catalog, query, insights |
| 文件 | `/files` | FolderOpen | 文件树 |
| 问答 | `/qa` | MessageSquare | RAG 问答 |
| Agent卡组 | `/agent` | Bot | 子路由: analysis |
| 性能 | `/profile` | Flame | 性能剖析 |
| 工作台 | `/studio` | Sparkles | 分析工作室 |

### 图谱子导航（GraphModuleNav）

`components/graph-module-nav.tsx` 提供图谱系列模块的子导航：
- 可视化 → `/graph`
- 图谱浏览 → `/explorer`
- 实体目录 → `/catalog`
- Text2Cypher → `/query`
- 洞察 → `/insights`

**现状**: 图谱及其子模块结构已基本正确。

### 问答模块（qa/page.tsx）现状

- **综合 RAG 入口**: 已集成文档检索、向量检索、知识图谱检索、LLM 合成
- **执行链路展示**: 已有 `ExecutionChain` 组件，显示 4 步链路（向量语义检索 → 知识图谱查询 → Cypher 生成执行 → LLM 合成推理）
- **来源引用**: 已有 `SourceCard` 组件展示检索到的源码引用
- **Pin to Agent**: 按钮已存在（"固定到Agent卡组"），但功能是 **TODO 状态**（仅显示 toast 提示"开发中"）
- **Cypher 控制台**: **没有独立的 Cypher 查询控制台 UI**，仅在执行链路中提及 Cypher 生成

### 查询模块（query/page.tsx）现状

- **Text2Cypher**: 已实现自然语言 → Cypher 生成功能
- **Cypher 控制台**: 有深色主题编辑器，支持 Ctrl+Enter 执行
- **示例查询**: 5 个预定义 Cypher 查询模式
- **结果展示**: 表格格式，含行数、执行时间
- **查询历史**: 保留最近 10 条查询
- **子导航**: 使用 GraphModuleNav 组件

**现状**: 已正确归属在图谱模块子导航中。

### Agent卡组模块（agent/page.tsx）现状

- **命名**: 已更名为"Agent卡组"（中文）/"Agent Cards"（英文）
- **分析策略**: 5 个预定义策略（架构审查、变更影响、新人导读、安全扫描、性能审计）
- **代码分析卡组**: 6 个分析面板（项目总览、依赖分析、调用链、质量分析、并发分析、版本快照），链接到 `/analysis?panel=*`
- **自由提问**: 流式问答界面
- **会话历史**: 历史记录列表

### 代码分析模块（analysis/page.tsx）现状

- 6 个面板（Overview/Dependencies/Call Chain/Quality/Concurrency/Snapshots）
- 从 Agent 页面的代码分析卡组链接过来
- 已作为 Agent 的子路由存在

**现状**: 已归属在 Agent卡组下，结构正确。

### i18n 命名现状

- `layout.agent` = 'Agent Cards' / 'Agent卡组' ✅
- 没有发现残留的"智能分析"命名

## 关键发现

### 已经正确的部分

1. ✅ "Agent卡组"命名已统一
2. ✅ 图谱子模块导航已建立（可视化、浏览、目录、Text2Cypher、洞察）
3. ✅ 查询模块已归属图谱子导航
4. ✅ 代码分析已作为 Agent 子路由
5. ✅ Q&A 执行链路展示已有基础实现
6. ✅ Q&A 没有独立的 Cypher 控制台（无重叠问题）

### 需要改进的部分

1. **Q&A 执行链路展示需增强**: 当前链路仅显示 4 步骤名称和耗时，缺少详细的通道命中信息、检索结果评分、重排路径等
2. **Q&A Pin-to-Agent 功能未实现**: 按钮存在但是 TODO
3. **Q&A 执行链路中仍提及 Cypher**: 执行链路第 3 步为"Cypher 生成执行"，虽然不是独立控制台，但可能造成概念混淆——需确认是否保留（这是后端 RAG 管线的一环，保留在链路展示中是合理的）

## 受影响的模块与接口

- **前端路由**: 无需变更（结构已正确）
- **前端组件**: Q&A 页面需要增强
- **后端 API**: 不需要修改（`api.graph.qa` 已返回执行链路数据）
- **i18n**: 可能需要补充新的翻译 key
