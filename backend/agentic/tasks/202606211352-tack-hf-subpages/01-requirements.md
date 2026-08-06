# 01 需求分析

## 文档信息

- Task ID: 202606211352-tack-hf-subpages
- 需求标题: Tack 子页 HF 化展示层重构
- 日期: 2026-06-21
- 负责人: Codex
- 关联需求/工单: 用户对话请求

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 已有 `hf/` 共享设计系统与 golden references，Tack hub 总览页已接近 HF 风格，但其下多个子页仍混用旧卡片、Badge、Input、顶部 pill 过滤与较松散布局。

### 1.2 触发原因

用户要求把 `tack/*` 子页面改向 Hugging Face look，复用已 shipped 的 `@/components/hf/` 组件，并保持所有现有功能、数据抓取和中英文 i18n。

### 1.3 当前痛点

- `tools`、`skills`、`workflows`、`memory`、`hooks`、`llm` 页面密度和视觉语言不一致。
- 多处使用 amber/gold 风格或旧 `Card/Badge/Input` 组合，不符合"亮底基调、黑主按钮、去金"。
- 过滤器主要是顶部 pill/select，未向 golden 页面中的 `FilterRail` 收敛。
- 多处硬编码中文，需要保留中英文双语体验。

## 2. 目标与非目标

### 2.1 目标

- 仅做 presentation refactor，保留所有数据 fetching、过滤、搜索、展开、CRUD/run/config、mutation、toast、状态、空态与加载态。
- 对六个 Tack 子页复用 `PageHeader`、`FilterRail`、`AssetCard`、`AssetGrid`、`Tag`、`EmptyState`、`CardSkeleton` 等 HF 组件。
- 把列表/卡片/表格式内容收敛到 HF 密度：窄边框、紧凑间距、细字号、亮底。
- 主操作按钮保持黑色 primary；移除 gold/amber/yellow 主题感，只保留必要的语义小色点。
- 保留英文/中文双语。

### 2.2 非目标

- 不改后端 API、接口 schema、数据库、鉴权、部署配置。
- 不新增功能、不删除功能、不重写业务逻辑。
- 不修改 Tack 父级 layout、其他页面或全局样式。
- 不运行 docker/build/npm，不提交 commit。

## 3. 用户故事（User Stories）

1. 作为 Code Scalpel 用户，我希望 Tack 子页和 Codesets/Skills golden 页面视觉一致，以便更快扫描 agent 工具链配置。
2. 作为 agent 管理者，我希望工具、技能、工作流、记忆、Hook 和 LLM 配置的搜索、过滤、展开与操作都保留，以便重构后不损失工作流。
3. 作为双语用户，我希望英文和中文界面都能显示清楚的文案，以便在任一语言下完成管理操作。
4. 作为 reviewer，我希望代码只改展示层且范围清晰，以便后续 build/deploy/screenshot 验收可控。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 目标页面列表、mandatory references、设计约束、禁止命令。
- 系统输入: `docs/hf-design-system.md`、golden 页面、HF clone references、现有 `hf/` 组件 API。
- 依赖输入: `api.agent.*`、`api.hooks.*`、`api.observability.*` 查询/变更结果。

### 4.2 输出

- 页面输出: 六个 Tack 子页的 HF 化 UI。
- 数据输出: 无新增数据输出。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/app/(dashboard)/tack/tools/page.tsx`
- `web/app/src/app/(dashboard)/tack/skills/page.tsx`
- `web/app/src/app/(dashboard)/tack/workflows/page.tsx`
- `web/app/src/app/(dashboard)/tack/memory/page.tsx`
- `web/app/src/app/(dashboard)/tack/hooks/page.tsx`
- `web/app/src/app/(dashboard)/tack/llm/page.tsx`

### 5.2 涉及接口

- 只消费既有前端 API client：`listTools`、`listSkills`、`listAllMemories`、`promoteMemory`、`deleteAnyMemory`、`hooks.list/update`、`getConfig`、`updateFlag`、`getToolRoutes`、`updateToolRoutes`、`updateProviderBindings`、`observability.getAgent`。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据结构或存储变更。保留 local state 与 react-query cache 行为。

### 5.5 涉及部署/运维

- 无部署变更。用户明确由 reviewer 后续 build/deploy/screenshot。

## 6. 约束条件

- 技术约束: Next.js + Tailwind；优先复用 `@/components/hf/`；presentation only。
- 时间约束: 当前 turn 内完成改动与文档闭环。
- 兼容性约束: 保持现有 API 调用、queryKey、mutation、toast 和行为不变。
- 安全/权限约束: 不改鉴权；不运行被禁止的 docker/build/npm；不 commit。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 展示层重构误删按钮或交互 | 用户无法执行既有管理动作 | 中 | 逐页列功能清单，改动时保留原 state/query/mutation |
| 硬编码中文导致英文缺失 | 不符合 i18n EN+ZH | 中 | 页面内使用 `useI18n().locale` 分支补足文案 |
| `AssetCard` 难表达可展开详情 | 展开参数/提示词/步骤丢失 | 中 | 保持外层卡片语义，展开区仍用紧凑详情块 |
| 未运行 build 导致潜在类型错误 | reviewer 构建阶段发现问题 | 中 | 做静态自查、grep 检查和人工类型路径检查；明确未跑 build 的原因 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 六个目标页完成 HF 化 | 使用 `hf/` 组件、亮底、黑 primary、密度接近 golden pages | US-1 |
| AC-2 | 功能不丢失 | 原有搜索、过滤、展开、统计、mutation、配置选择仍存在 | US-2 |
| AC-3 | 中英文双语 | 页面文案根据 `locale` 显示中文或英文 | US-3 |
| AC-4 | 范围受控 | 不改其他页面/globals，不跑禁止命令，不 commit | US-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；用户约束已足够明确。
- 是否存在阻塞: 无。验证阶段受用户禁止命令限制，不执行 build/npm/docker。
