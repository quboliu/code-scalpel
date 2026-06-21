# 01 需求分析

## 文档信息

- Task ID: 202606211237-hf-codesets-foundation
- 需求标题: HF 化 codesets 金标准基础组件与页面重构
- 日期: 2026-06-21
- 负责人: Codex
- 关联需求/工单: 用户对话需求

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 需要建立 Hugging Face 风格的统一列表页设计基础，让后续 codesets、diagram-sets、skills、market 等页面可以复用同一套页面头、过滤侧栏、资产卡片、网格、标签、空态和骨架屏组件。

### 1.2 触发原因

当前 `/codesets` 已经最接近 HF 列表页模式，但其筛选侧栏、卡片、空态和加载态仍是页面内局部实现，其他页面无法直接复制为金标准。

### 1.3 当前痛点

- 资产卡片、筛选 rail、页头等视觉模式未沉淀为共享组件。
- `/codesets` 的页面结构与 `docs/hf-design-system.md` 规定的统一骨架还不完全一致。
- 重构必须保留现有数据拉取、筛选、搜索、排序、网格/列表切换、新建入口、链接和 i18n，不能用视觉升级交换功能缺失。

## 2. 目标与非目标

### 2.1 目标

- 在 `web/app/src/components/hf/` 下创建可复用的 HF 风格组件：`PageHeader`、`FilterRail`、`AssetCard`、`AssetGrid`、`Tag`、`EmptyState`、`CardSkeleton`。
- 将 `/codesets` 页面重构为上述组件的金标准引用。
- 保留 `/codesets` 现有所有功能：数据拉取、语言/可见性/来源筛选、搜索、排序、网格/列表切换、本地视图模式持久化、新建入口、卡片链接、空态、加载态、错误态和中英文渲染。
- 遵守亮底、黑色主按钮、紧凑 HF 密度、语言色点、分类/引擎 tag 色彩克制等设计契约。

### 2.2 非目标

- 不改 API、后端、数据库、鉴权或业务数据结构。
- 不改全局 Tailwind 配置、`globals.css` 或其他页面。
- 不运行 docker、docker compose、live stack、`npm install` 或 build。
- 不引入新依赖。
- 不把仓库 `skills/` 目录误解为 dev-time agent skill。

## 3. 用户故事（User Stories）

1. 作为 codesets 页面使用者，我希望视觉更接近 HF 的紧凑列表页，以便一屏看到更多真实代码集。
2. 作为 codesets 页面使用者，我希望仍可按语言、可见性和来源筛选，以便快速定位代码集。
3. 作为 codesets 页面使用者，我希望搜索、排序、网格/列表切换、新建 Codeset 和卡片跳转都保持可用，以便现有工作流不中断。
4. 作为中文或英文用户，我希望新增展示文案仍按当前 locale 渲染，以便页面语言一致。
5. 作为后续页面实施者，我希望有一套 `hf/` 共享组件作为金标准，以便复用视觉语言而不复制页面内杂散实现。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 搜索关键词、筛选点击、排序选择、视图切换、新建入口点击、卡片/行点击。
- 系统输入: `api.projects.list()` 返回的 `Project[]`；`useI18n()` 当前 locale。
- 依赖输入: `docs/hf-design-system.md`、HF 参考源码、`langColor()`、`tagColor()`、现有 shadcn UI 原语。

### 4.2 输出

- 页面输出: HF 风格的 `/codesets` 列表页，包含页头、过滤侧栏、工具条、网格卡片或列表行、空态、错误态和加载态。
- 数据输出: 无新增持久数据；继续写入 `localStorage['codesets.view']` 保存视图模式。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/components/hf/`
- `web/app/src/app/(dashboard)/codesets/page.tsx`
- `agentic/tasks/202606211237-hf-codesets-foundation/`

### 5.2 涉及接口

- 继续使用 `api.projects.list()`，不改变接口契约。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据结构变更。
- 继续使用浏览器 localStorage 保存视图模式。

### 5.5 涉及部署/运维

- 无部署脚本或运维变更。

## 6. 约束条件

- 技术约束: Next.js client component、TypeScript、Tailwind utility、lucide icons、现有 `cn/langColor/tagColor`。
- 时间约束: 本轮只交付组件与 `/codesets` 金标准页。
- 兼容性约束: 不改业务逻辑和数据拉取；中英文必须保留。
- 安全/权限约束: 不触碰鉴权、支付、生产配置、数据库。
- 执行约束: 不运行 docker、docker compose、live stack、`npm install` 或 build。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 展示层重构遗漏某个筛选或视图功能 | 用户现有工作流退化 | 中 | 逐项对照原页面状态与交互，保持数据流不变 |
| 新通用组件过度耦合 codesets | 后续页面难复用 | 中 | 组件只接收 props，不内置业务请求或 codeset 专属逻辑 |
| 未运行构建导致类型错误未发现 | reviewer 后续 typecheck 失败 | 中 | 通过静态阅读和 TypeScript 类型设计降低风险，并在验证文档中明确未运行构建原因 |
| 视觉过度复刻 HF 内容 | 偏离 Code Scalpel 信息架构 | 低 | 借皮不借骨，只复用 DOM 密度和视觉节奏 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 共享组件创建完整 | `hf/` 下包含本次要求的 7 个组件，均 typed、props 驱动、无业务请求 | US-5 |
| AC-2 | `/codesets` 使用新组件 | 页面使用 `PageHeader`、`FilterRail`、`AssetCard`、`AssetGrid`、`EmptyState`、`CardSkeleton` 等组件组织展示 | US-1, US-5 |
| AC-3 | 功能无丢失 | 数据拉取、三类筛选、搜索、排序、视图切换、localStorage、新建入口、链接、空态、加载态、错误态均保留 | US-2, US-3 |
| AC-4 | i18n 保留 | 新增或重组的显示文字通过现有 `t()` 或 locale 分支提供中英文 | US-4 |
| AC-5 | 约束遵守 | 不改全局样式/配置，不运行被禁止命令，不提交 commit | US-1, US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 本轮按用户要求不运行 build/typecheck；最终视觉需由 human reviewer 在主 repo live stack 截图验收。
- 是否存在阻塞: 无实施阻塞。
