# 01 需求分析

## 文档信息

- Task ID: 202606040153-composer-mention-bugfix
- 需求标题: 修复 Composer 建议弹层与 `@` 资源可见性问题
- 日期: 2026-06-04
- 负责人: Codex
- 关联需求/工单: `202606040148-composer-bug-triage`

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 通过共享 Composer 提供全站聊天输入能力，用户应能用 `/` 调能力、用 `@` 引用自己拥有的 codeset、diagram set、document、writing paradigm、diagram paradigm 等资源。

### 1.2 触发原因

用户提供的最新两张截图显示 Cody 的 `/` 与 `@` 建议弹层文字和后方欢迎内容重叠；用户同时反馈 `/diagram-sets` 与 `/doc-collections` 页面可见的很多资源，在 Cody `@` 面板中无法选到。

### 1.3 当前痛点

- `/` 与 `@` 候选弹层不可读，基础输入体验被破坏。
- Cody `@` 候选疑似只暴露 codeset 或漏掉大量图集/文档资源，偏离 ADR 0015 的稳定全集 registry 决策。
- 若只看 build 或接口 200，无法证明用户实际看到的问题已修复。

## 2. 目标与非目标

### 2.1 目标

- 修复 Composer 候选弹层背景、层级、布局，使 `/` 与 `@` 列表不再透出后方聊天内容。
- 修复 Cody `@` 资源候选可见性，使用户在 `/diagram-sets` 可见的自有图集与平台 builtin 图集、以及 `/doc-collections`/Space 汇聚里可见的自有 markdown 文件能在 Cody `@` 面板检索并插入。
- 用真实 live 前端、真实登录态、截图、DOM 几何与网络/API 证据完成症状级验证。

### 2.2 非目标

- 不处理 `advisor_conversations` 头表 drop。
- 不重构整个资产可见性模型。
- 不把 Market 中他人 public 资产直接加入 `@` 候选；仍遵守 Fork-first 与 owner-scoped 原则。平台 builtin 图集属于 system 资源，可只读引用。

## 3. 用户故事

1. 作为 Cody 用户，我希望输入 `/` 时能清楚看到命令候选，以便快速选择能力。
2. 作为 Cody 用户，我希望输入 `@` 时能清楚看到资源候选，以便给本轮对话挂上下文。
3. 作为拥有图集的用户，我希望 `/diagram-sets` 页面中我的图集和平台内置图集能在 Cody `@` 面板中出现，以便引用图集给 agent。
4. 作为拥有文档/Space markdown 文件的用户，我希望 `/doc-collections` 页面汇聚可见的 markdown 文件能在 Cody `@` 面板中出现，以便引用文件给 agent。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 在 Cody Composer 中输入 `/` 或 `@`，以及资源名称片段。
- 系统输入: 当前登录用户身份、Composer registry、资源候选 API 返回。
- 依赖输入: `/projects`、`/diagrams`、`/documents`、`/doc-creation/templates`、`/diagram-paradigms` 等候选端点。

### 4.2 输出

- 页面输出: 可读的候选弹层、可选择的 `@` 资源、引用托盘 chip。
- 接口输出: owner-scoped 资源候选列表。
- 日志/指标输出: 本任务不新增常驻日志；必要诊断只用临时脚本/浏览器观测。

## 5. 影响范围

### 5.1 涉及模块

- 前端共享 Composer。
- Cody registry 与 Cody overlay。
- 资源候选 API 调用与后端列表端点。

### 5.2 涉及接口

- `GET /api/v1/projects?scope=mine`
- `GET /api/v1/diagrams?scope=mine`
- `GET /api/v1/documents?scope=mine`
- `GET /api/v1/doc-creation/templates?scope=mine`
- `GET /api/v1/diagram-paradigms?scope=mine`
- `GET /api/v1/space/my-files?kinds=markdown`

### 5.3 涉及配置

- 无预期配置变更。

### 5.4 涉及数据/存储

- 无预期 schema 变更。

### 5.5 涉及部署/运维

- 若改前端需重建并重启 frontend 服务；若改后端需重建并重启 server 服务。

## 6. 约束条件

- 技术约束: 遵守 ADR 0015，Cody registry 必须稳定全集，不按路由隐藏资源类型。
- 时间约束: 先修 P0 用户可见问题。
- 兼容性约束: 不破坏 draw/doc 已接入共享 Composer 的行为。
- 安全/权限约束: `@` 候选仍只能包含 owner-scoped 资源或 system 范式，不引入跨 owner 直引。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 浮层修复只覆盖 Cody，破坏 doc/draw Composer | 其它表面回归 | 中 | 在共享组件层修复并保留通用结构，至少执行 Cody `/`/`@` 症状验证 |
| 资源候选扩大为可见全部 public | 违反 Fork-first 权限原则 | 中 | 只对齐“我的资产”与 system 范式，不把他人 public 加入 Cody `@` |
| 只修 API 不修 UI | 用户仍无法选择 | 中 | 真实浏览器输入 `@` 并检查 DOM 与截图 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | `/` 弹层可读 | 输入 `/` 后弹层有不透明背景，候选项不与后方聊天内容重叠 | 1 |
| AC-2 | `@` 弹层可读 | 输入 `@` 后弹层有不透明背景，候选项不与后方聊天内容重叠 | 2 |
| AC-3 | Cody `@` 可见图集 | 至少一个自有图集与一个平台 builtin 图集能在 Cody `@` 候选中出现并插入 | 3 |
| AC-4 | Cody `@` 可见文件/文档 | 至少一个 `/space/my-files?kinds=markdown` 可见的 markdown 文件能在 Cody `@` 候选中出现并插入 | 4 |
| AC-5 | 真实前端验证 | frontend-verify 截图、DOM 几何、console error 结果落入 `04-verification.md` | 1-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 需用真实 API/浏览器确认资源漏在后端还是前端显示层。
- 是否存在阻塞: 暂无。
