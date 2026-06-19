# 01 需求分析

## 文档信息

- Task ID: 202606191109-ua-cards-knowledge-panel-relations
- 需求标题: Cards Knowledge/Info 面板展示 UA 风格关系
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: 用户指定任务

## 1. 需求背景

Cards 视图正在向 Understand Anything 风格的知识浏览体验靠拢。用户选中知识节点时，右侧 Knowledge/Info 面板需要不仅说明节点本身，也要解释它与其他知识节点的关系，帮助用户从一个节点继续探索相关主题、来源、断言或文档。

## 2. 目标与非目标

### 2.1 目标

- 在 Cards Knowledge/Info 面板展示节点分类/类型、出链关系、入链关系和简短内容预览。
- 关系来源优先使用实际 knowledge graph edges；在 edges 不足时兼容读取 `knowledgeMeta.wikilinks` / `knowledgeMeta.backlinks` 字符串列表作为补充。
- 点击可解析到图中节点的关系项时，调用父层 reveal/select 回调。
- 为关系分组、空态、点击触发 reveal 添加聚焦测试。

### 2.2 非目标

- 不改 Cards container 分组算法。
- 不改文件浏览器面板。
- 不新增后端接口、数据库结构或部署配置。
- 不伪造底层数据没有提供的关系或摘要。

## 3. 用户故事（User Stories）

1. 作为 Cards 视图用户，我希望选中知识节点后看到它属于什么类型和分类，以便快速判断当前信息的语义角色。
2. 作为 Cards 视图用户，我希望看到当前知识节点指向哪些节点，以便沿着 wikilinks 或等价出链继续探索。
3. 作为 Cards 视图用户，我希望看到哪些节点反向引用当前节点，以便理解它被哪些主题、文档或断言支撑或引用。
4. 作为 Cards 视图用户，我希望点击面板中的关系项后画布能 reveal/select 目标节点，以便不离开当前工作流完成跳转。
5. 作为 Cards 视图用户，我希望没有关系数据时看到明确空态，以便知道不是界面加载失败。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 在 Cards 视图中选中 knowledge node，点击关系项。
- 系统输入: `CardsKnowledgeNode`、`CardsKnowledgeGraph.edges`、`CardsKnowledgeNode.meta.wikilinks/backlinks`、locale。
- 依赖输入: 父层 `onReveal(nodeId)` 回调。

### 4.2 输出

- 页面/接口输出: Knowledge/Info 面板展示节点类型、分类、摘要预览、outgoing / incoming 关系分组和空态。
- 数据输出: 无持久化数据变更。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

- Cards Knowledge/Info 面板。
- Cards sidebar 向面板传递 graph 与 reveal 回调。
- Cards knowledge graph 局部展示 helper / 类型。
- Cards locale 与局部 CSS。
- 前端聚焦测试。

## 6. 约束条件

- 技术约束: 只改 Cards 知识/信息面板相关文件和必要测试/locale/style；手工编辑用 `apply_patch`。
- 兼容性约束: 当 graph 或 meta 关系缺失时保持稳定空态；不能让旧知识节点渲染失败。
- 安全/权限约束: 不触碰鉴权、后端、生产配置和 compose。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| meta 中 wikilinks/backlinks 可能只是标题或路径，不是节点 id | 点击无法 reveal | 中 | 仅对能解析到现有节点的项启用点击，否则作为文本关系展示 |
| 同一关系同时来自 edge 和 meta | 面板重复展示 | 中 | 按 direction + target/label/type 去重 |
| 未做真实页面冒烟 | 可能遗漏浏览器布局问题 | 低 | 聚焦组件测试覆盖行为；若 live 未部署本地改动，则在交付记录残余风险 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 关系分组 | 选中节点时按 outgoing / incoming 展示 graph edge 或 meta 关系项 | US-2, US-3 |
| AC-2 | 空态 | 无关系时显示明确空态，不抛错、不伪造数据 | US-5 |
| AC-3 | reveal 交互 | 点击可解析到节点的关系项调用父层 `onReveal(targetNodeId)` | US-4 |
| AC-4 | 内容预览 | 面板继续展示类型/分类和简短摘要/摘录预览 | US-1 |
| AC-5 | 测试 | 聚焦测试覆盖关系分组、空态和 reveal 行为 | US-2, US-3, US-4, US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需新增后端数据；前端按已有 graph/meta 做稳定适配。
- 是否存在阻塞: 暂无。
