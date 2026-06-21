# 01 需求分析

## 文档信息

- Task ID: 202606211352-tasks-hf-refactor
- 需求标题: Tasks 子页面 HF 化展示重构
- 日期: 2026-06-21
- 负责人: Codex
- 任务分级: A

## 1. 需求背景

Code Scalpel 已有 `hf/` 共享设计系统与金标准页面（`codesets`、`tasks`、`studio`），但 `tasks/*` 子页面仍保留较多旧式 `Card`、顶部散落控件与硬编码中文文案。用户要求把这些子页面收敛到 Hugging Face 风格：亮底、中性灰、黑色主按钮、密集信息排版、复用 `PageHeader`、`FilterRail`、`AssetCard`、`AssetGrid`、`Tag`、`EmptyState`、`CardSkeleton`。

## 2. 目标与非目标

### 2.1 目标

- 重构 `tasks/all`、`tasks/agent`、`tasks/routines`、`tasks/routines/[id]`、`tasks/services` 的展示层。
- 保留所有现有功能：轮询、实时流、筛选、搜索、行操作、例程 CRUD、调度、服务状态、分页或加载更多、外部链接。
- 保持 EN/ZH 双语，例程页面现有硬编码中文需纳入 i18n。
- 复用现有 `hf/` 设计系统，必要时仅做最小兼容扩展并说明理由。
- 遵守用户限制：不跑 Docker、不跑 build/npm、不提交、不改其它页面或全局样式。

### 2.2 非目标

- 不修改后端 API、数据库结构、鉴权、部署配置。
- 不改变业务数据流、React Query key、轮询频率、mutation 行为。
- 不新增任务功能或重新设计信息架构。
- 不执行构建、部署或截图验收；这些由 reviewer 后续完成。

## 3. 用户故事

1. 作为任务中心用户，我希望全部任务页使用统一的 HF 风格筛选与列表，以便快速搜索、筛选、打开或停止任务。
2. 作为运维观察用户，我希望 Agent 会话、服务健康与 Worker 指标页面更密集一致，以便一屏内看到更多状态与异常。
3. 作为例程管理用户，我希望例程列表和详情保留新建、启停、触发、fork、删除和历史查看能力，以便继续管理定时任务。
4. 作为中英文用户，我希望页面文案跟随语言设置切换，以便在 EN/ZH 两种界面下都有完整可读体验。
5. 作为代码维护者，我希望这些页面复用 `hf/` 组件，以便后续 UI 收敛成本更低。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 搜索关键词、筛选项、例程表单、按钮操作。
- 系统输入: `useUnifiedTasks()`、`api.observability.*`、`api.routines.*` 返回的数据与轮询更新。
- 依赖输入: 当前语言、当前用户 ID、浏览器 location hostname。

### 4.2 输出

- 页面输出: HF 化页头、筛选侧栏、密集列表/卡片、状态徽标、空态、加载态和错误态。
- 数据输出: 无新增持久化输出；仅保留现有 mutation 请求。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/app/(dashboard)/tasks/all/page.tsx`
- `web/app/src/app/(dashboard)/tasks/agent/page.tsx`
- `web/app/src/app/(dashboard)/tasks/routines/page.tsx`
- `web/app/src/app/(dashboard)/tasks/routines/[id]/page.tsx`
- `web/app/src/app/(dashboard)/tasks/services/page.tsx`
- 可能补充 `web/app/src/lib/i18n.tsx` 的例程文案。

### 5.2 涉及接口

- 只复用既有前端 API client，无接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据结构或存储变更。

### 5.5 涉及部署/运维

- 无部署变更；reviewer 后续构建、部署和截图。

## 6. 约束条件

- 必须先读金标准页面、`docs/hf-design-system.md`、HF 参考源码。
- 借皮不借骨：只改展现，不改业务逻辑。
- 亮底基调，黑色主按钮，避免金/黄/琥珀主题化。
- 保留所有功能和数据抓取。
- 不运行 Docker、build、npm，不提交 Git，不修改非目标页面或全局样式。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 展示重构误删操作按钮 | 用户无法打开、停止、触发或管理任务 | 中 | 按页面逐项对照现有交互，代码审查确认按钮仍绑定原 handler |
| 例程页面 i18n 补全遗漏 | EN/ZH 下出现 key 或硬编码混杂 | 中 | 将新增文案成对加入 `en` / `zh`，避免只写中文 |
| 颜色替换影响状态可读性 | 异常/降级状态不明显 | 低 | 用 rose/red/emerald/cyan/violet/neutral 保留语义层次 |
| 未运行 build 导致类型问题未发现 | reviewer 构建可能失败 | 中 | 做静态代码自查；在验证文档中明确未运行原因 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 五个目标页面使用 HF 化视觉骨架 | 页面包含统一 `PageHeader`、中性亮底、密集列表/卡片与黑色主按钮 | 1,2,3,5 |
| AC-2 | 功能未丢失 | 搜索、筛选、轮询、实时流、打开/停止、例程 CRUD 与服务链接仍存在 | 1,2,3 |
| AC-3 | 双语完整 | 新增/原硬编码例程文案有 EN/ZH key，不依赖单一中文 | 4 |
| AC-4 | 约束满足 | 未运行 Docker/build/npm，未提交，未改全局或非目标页面 | 5 |
| AC-5 | 交付可审查 | 每页有变更摘要、验证边界和未执行项说明 | 5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认；用户已明确 reviewer 后续构建/部署/截图。
- 是否存在阻塞: 无。
