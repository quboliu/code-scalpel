# 01 需求分析

## 文档信息

- Task ID: 202606192254-ua-cards-search-command-sources
- 需求标题: UA Cards Search / Command 跨 source 定位
- 日期: 2026-06-19
- 负责人: Codex Worker D
- 关联需求/工单: 总控 task `202606192243-ua-cards-full-parity-no-mobile`

## 1. 需求背景

### 1.1 业务背景

Cards graph 已有 structural、domain、knowledge 三种桌面视图。UA parity 审计指出 search/command 必须按 active source 工作，不能在 domain 或 knowledge 视图里误用结构图节点。

### 1.2 触发原因

当前 `CardsSearchResult.scope` 主要覆盖 `structure` / `knowledge`，domain search 是真实缺口。Command palette 是本项目增强能力，需要按当前 view 打开 search/filter/path/export 等工具，而不是寻找 UA 同名实现。

### 1.3 当前痛点

- domain 视图搜索缺 domain / flow / step 数据源。
- search result 缺少完整 source/reveal 语义，容易在 reveal 时混用结构 ID。
- command palette 不知道 active view，PathFinder / Export / Tour 等入口没有 view-aware 表达。
- 键盘处理需要避免在输入框、modal、help overlay 中抢键。

## 2. 目标与非目标

### 2.1 目标

- Search 识别 active source：structural 搜结构节点，knowledge 搜 knowledge node，domain 搜 domain / flow / step。
- Search result 带 source 与 reveal 语义；reveal 行为和导航切片的 active-view 合同对齐。
- Command palette 提供 view-aware 的 open/search/filter/path/export/Tour 与视图切换命令。
- 写 focused tests 覆盖 domain search、source-aware result 和 command registry。
- 创建本 worker 独立 task 文档并记录 commands。

### 2.2 非目标

- 移动端明确不做。
- 不把 command palette 对齐到 UA 同名实现；它是本项目增强能力。
- 不做导航切片的大范围改造；只接入 reveal 所需的最小 active-view 合同。
- 不部署、不 push、不跑 compose。

## 3. 用户故事

1. 作为 Cards 用户，我希望在结构视图搜索时只看到结构节点，以便定位 package、file、symbol 时保持结构导航语义。
2. 作为 Cards 用户，我希望在 knowledge 视图搜索时只看到 knowledge node，以便 reveal 后不会跳到结构图。
3. 作为 Cards 用户，我希望在 domain 视图搜索时只看到 domain、flow、step，以便直接定位领域流程和步骤。
4. 作为 Cards 用户，我希望命令面板能按当前视图打开 Search、Filter、PathFinder、Export 和 Tour，以便工具作用对象可预期。
5. 作为键盘用户，我希望快捷键不干扰输入框、modal 和 help overlay，以便编辑和关闭交互不会互相抢键。

## 4. 输入与输出

### 4.1 输入

- 用户输入: search query、search mode、command palette query / action、键盘快捷键。
- 系统输入: `CardsGraphViewMode`、`CardsGraphModel`、`CardsKnowledgeGraph`、`CardsDomainGraph`、locale。
- 依赖输入: UA 参考源码只读审计结论。

### 4.2 输出

- 页面输出: active source 对应的 search result 与 command action。
- 数据输出: search result 明确携带 `scope` 和 reveal target。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及模块

- Cards search result 类型和 search bar 展示。
- Structural / knowledge / domain search lib。
- CardsGraphView 的 active source 分发。
- Cards command registry。
- Search / command focused tests。

### 5.2 涉及接口

- 无后端 API 变更，仅前端内部类型和 callback context。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: domain search 需支持 native `CardsDomainGraph`，缺 native 时支持 projected domain graph。
- 兼容性约束: structural / knowledge 既有搜索行为不回退。
- 并行约束: 其他 worker 会修改 navigation/details/export；不得 revert 他人改动。
- 操作约束: 独立 worktree，完成后 commit，不 push、不部署、不跑 compose。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| domain result 用错结构图 ID | reveal 跳错视图 | 中 | result 同时表达 source 与 reveal target，GraphView 按 scope 分发 |
| GraphView 改动和导航切片冲突 | 合并冲突 | 中 | 只改 search/command wiring 小段落 |
| command 快捷键抢输入框或 overlay | 键盘体验回退 | 低 | 复用现有 shortcut hook 的输入/overlay guard，并补测试确认 command registry 不绑定全局键 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | structural source search | structural 模式返回 `scope=structure` | 1 |
| AC-2 | knowledge source search | knowledge 模式返回 `scope=knowledge` 且无结构 selection | 2 |
| AC-3 | domain source search | domain 模式返回 `scope=domain` 的 domain / flow / step | 3 |
| AC-4 | source-aware reveal | result 提供 source/reveal target，GraphView 按 scope 分发 | 1-3 |
| AC-5 | command view-aware | command palette 包含 view switch 与当前 view 工具入口 | 4 |
| AC-6 | 键盘不抢键 | 不新增全局快捷键抢输入框、modal、help overlay | 5 |
| AC-7 | focused tests 通过 | search/command 相关 Vitest 通过 | 1-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
