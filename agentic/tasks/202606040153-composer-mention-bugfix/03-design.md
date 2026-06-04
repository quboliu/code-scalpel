# 03 方案设计

## 文档信息

- Task ID: 202606040153-composer-mention-bugfix
- 需求标题: 修复 Composer 建议弹层与 `@` 资源可见性问题
- 日期: 2026-06-04
- 负责人: Codex

## 1. 设计目标

- 以 `diagnose` 流程修复 bug：先建立可重复复现环，再定位、修复、回归。
- 修复共享 Composer 的浮层可读性，不引入各调用点散补。
- 保持 Cody `@` 的稳定全集 registry，修正候选覆盖和截断策略，使图集、Space markdown 文件、文档、写作范式不被 codeset 结果挤掉。
- 对齐前端候选与 Cody 后端 `pkg/agent` resolver 合同，避免“前端能选、Agent 水合时丢弃”。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅在 Cody 外层加背景或 z-index | 快 | 只修一个调用点，可能遮不住共享组件问题 | 否 |
| B | 在共享 MentionPopover 处修复不透明背景、层级和候选布局 | 一处修复所有 Composer 表面，符合共享组件原则 | 需验证不会影响 doc/draw | 是 |
| C | 修改后端资源接口，扩大 `scope=mine` 为 visible/public | 可能让更多东西出现 | 违反 ADR 0015 Fork-first，权限风险 | 否 |
| D | 调整前端候选聚合策略，按 kind 轮询合并，避免 codeset 或 document 挤掉其它类 | 不改权限模型，解决跨类型可见性 | 同类前几条展示会减少 | 是 |
| E | Cody `diagram_set` 同时拉自有图集与平台 builtin 图集，新增 Space markdown `file` kind | 对齐 `/diagram-sets` 与 `/doc-collections` 实际可见资源 | 需要后端 resolver 配合同步放开 | 是 |
| F | 扩大为所有 public/market 资源可直引 | 看起来“更多” | 权限与 Fork-first 风险大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 建立 frontend-verify 脚本：打开真实 Cody，输入 `/`、裸 `@`、`@发布验证`、`@基础流程（D2）`，截图、量弹层与候选行、抓相关网络响应计数。
- 弹层修复在共享 `MentionPopover` 完成：Tailwind 注册 `popover` 色板，popover 根节点加 `z-50`，保持内部滚动。
- `@` 候选聚合改为按 kind round-robin 合并，再总量截断，避免后置 kind 饥饿。
- Cody `diagram_set` fetcher 拉两路：`scope=mine` 自有图集 + `scope=public&source_kind=builtin` 平台内置图集，去重后展示；不包含他人 public/published 图集。
- Cody 新增 `file` kind，来源为 `/space/my-files?kinds=markdown`，只列当前用户拥有的 Space markdown file。
- `pkg/agent` resolver 同步放开平台 builtin 图集，修复 `writing_paradigm` 使用 `document_template_versions.id` 的合同，并新增 `file` kind 当前版本正文水合。

### 3.2 选择理由

- `MentionPopover` 是共享路径，适合做根本修复。
- ADR 0015 明确 Cody registry 应稳定全集；“候选截断导致后置类型消失”属于前端聚合策略问题，优先在聚合层解决。
- API 证据显示 builtin 图集是平台 system 资源，属于可安全只读引用；他人 public/published 仍不直引，避免权限回归。
- 前端新增 kind 必须后端可水合，否则会形成不可见的语义丢失；因此本任务同步补 `pkg/agent` 单测。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 建立真实浏览器复现环 | AFK | — | 1-4 | frontend-verify 脚本输出截图、DOM、网络计数 |
| S-2 | 修复共享弹层可读性 | AFK | S-1 | 1-2 | `/` 与 `@` 截图无重叠，DOM 背景不透明 |
| S-3 | 修复 `@` 跨类型资源候选覆盖 | AFK | S-1 | 3-4 | Cody `@` DOM 中出现 diagram_set 与 document 候选并可插入 |
| S-4 | 修复 Cody 后端引用水合合同 | AFK | S-3 | 3-4 | `pkg/agent` resolver 单测覆盖 builtin diagram、writing version、file |
| S-5 | 构建、部署、live 回归 | AFK | S-2, S-3, S-4 | 1-4 | build + docker 部署 + frontend-verify |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Composer 浮层 chrome | 共享修复背景、层级、滚动边界 |
| 代码（模块/接口级） | 候选聚合策略 | 改为跨 kind round-robin 合并 |
| 代码（模块/接口级） | Cody registry | diagram_set 加 builtin 图集；新增 Space markdown file kind |
| 代码（模块/接口级） | Agent reference resolver | 支持 builtin diagram、writing paradigm version id、Space markdown file |
| 接口 | 无破坏性新增 | 复用 `/diagrams` 既有 `scope`/`source_kind` 与 `/space/my-files` |
| 配置 | 无 | 不改配置 |
| 部署 | frontend/server 按实际改动重建 | 只重建改动服务 |
| 文档 | 任务文档与验证记录 | 新加坡中文 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无破坏性新增；Cody 新增使用既有 `GET /space/my-files?kinds=markdown`。
- 请求: `api.composer.candidatesDiagramSet` wrapper 增加可选 `scope` 与 `source_kind` 参数，默认仍为 `scope=mine`。
- 响应: 无结构变更。
- 兼容性: 默认行为保持原 `scope=mine`，只有 Cody registry 显式请求 builtin 图集。

### 6.2 数据结构变更

- 无预期 DB schema 变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 保持资源 kind 字符串不变。
- 前端兼容: 共享 Composer 的 props 契约不变。
- 数据兼容: 无数据迁移。
- 部署兼容: 若只改前端，仅需重建 frontend。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| z-index 提高过度覆盖其它 UI | 交互遮挡 | 限定在 Composer popover 内，点击选择后关闭 | frontend-verify 截图与 DOM |
| round-robin 聚合降低 codeset 首屏数量 | codeset 候选少一些 | 保持总量 24，裸 `@` 展示更多类型，搜索时仍按 q 精确过滤 | 候选 DOM 类型分布 |
| API 端点慢导致空态闪烁 | 体验噪声 | 保持 loading 状态与并发拉取 | 网络响应时间 |
| 前端可选但后端丢引用 | Agent 实际拿不到上下文 | `pkg/agent` resolver 补单测与实现 | Go 回归测试 |

## 9. 回滚方案

### 9.1 回滚条件

- 修复后 Cody 无法输入或选择候选。
- doc/draw Composer 出现明显回归。
- 资源候选包含不应直接 `@` 的他人 public 资产。

### 9.2 回滚步骤

1. revert 本任务提交。
2. 重新构建并启动对应服务。
3. 用 frontend-verify 验证恢复到回滚前行为。

### 9.3 回滚影响

- 回滚后 `/`、`@` 弹层与资源可见性 bug 会恢复。

## 10. 验证方案

### 10.1 构建验证

- 前端改动执行对应 package 的 unit test 与 build。
- 后端改动执行 `pkg/agent` resolver 相关 Go 测试。

### 10.2 测试验证

- 补前端纯函数测试锁定候选 round-robin 合并策略。
- 补 `pkg/agent` resolver 单测锁定 builtin diagram、writing paradigm version id、Space markdown file 水合。

### 10.3 冒烟验证

- frontend-verify 对真实 Cody 输入 `/` 与 `@`，截图和 DOM 断言。
- API 验证对真实候选端点记录各类型 total/count。

### 10.4 监控观察点

- 浏览器 console error 为 0。
- 候选端点返回 2xx。
- Cody `@` 面板中至少出现 diagram_set 与 document 类型候选。

## 11. 诊断假设

1. 如果弹层重叠是因为 Tailwind 未生成 `bg-popover` 或层级不足，那么注册 `popover` 色板并加 `z-50` 后，computed background 会从透明变为实体色，z-index 会从 auto 变为 50。
2. 如果 `@` 资源不可见是因为 `useCandidates` 总量截断按 kind 顺序保留前 24 条，那么 API 会返回后置 kind，但 DOM 会缺少部分后置 kind；改成 round-robin 后裸 `@` DOM 会出现 File、Document、Writing paradigm、Diagram set 等类型。
3. 如果 `/diagram-sets` 大量资源不可 `@` 是因为 Cody 只拉 `scope=mine`，那么 API 会显示 `scope=mine` 数量远低于 builtin/system 可见数量；加 `scope=public&source_kind=builtin` 后，用 builtin 名称查询能出现 Diagram set 候选。
4. 如果 `/doc-collections` 大量资源不可 `@` 是因为页面汇聚 Space markdown file，而 Cody 没有 file kind，那么 `/space/my-files?kinds=markdown` 会返回可见文件；新增 file kind 后，用文件名查询能出现 File 候选。
5. 如果前端可选资源后端不可水合，那么 `pkg/agent` resolver 单测会失败；修复 resolver 后这些单测必须通过。

## 12. 设计结论

- 是否可实施: 是。
- 实施边界: 先修 Composer P0，不处理 `advisor_conversations`。
- 需补充事项: 复现脚本跑完后在 `04-verification.md` 更新实际证据。
