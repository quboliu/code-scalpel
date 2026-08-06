# 01 需求分析

## 文档信息

- Task ID: 202606211425-hf-codeset-detail-shell
- 需求标题: CodeSet 详情 Shell HF 化重构
- 日期: 2026-06-21
- 负责人: Codex
- 关联需求/工单: 用户对话直接提出

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的 codeset 详情页承载约 15 个分析相关标签页，shell 负责实体头、面包屑、标签导航与概览页主入口。列表页已使用 `@/components/hf/` 设计系统，详情页 shell 需要与 Hugging Face model-detail 风格对齐。

### 1.2 触发原因

用户要求只重构三个 shell 文件：`layout.tsx`、`page.tsx`、`_components.tsx`，不改各标签内容页、不改功能、不跑 build/npm/docker、不提交。

### 1.3 当前痛点

- 详情 layout 只有轻量面包屑和底线式 tab，缺少 HF model-detail 式实体头。
- overview 仍使用较多 shadcn 默认卡片与 badge，密度和列表页 HF 视觉不一致。
- `_components.tsx` 的共享卡片、tab button、顶部导航仍偏通用后台风格，可在保持 API 的前提下向 HF 视觉收敛。

## 2. 目标与非目标

### 2.1 目标

- 将 codeset detail shell 改成亮底、黑色主按钮、紧凑密度的 HF model-detail frame。
- 保留所有已有 tabs、links、active route 逻辑、数据获取、上传弹窗、分析触发、产物状态、项目画像、时间线等功能。
- `page.tsx` 复用 `hf/Tag`、`hf/EmptyState` 等共享设计系统组件。
- `_components.tsx` 保持所有导出名称与函数签名向后兼容，仅调整视觉 class。

### 2.2 非目标

- 不修改 graph/files/qa/explorer/space/profile/agent 等标签内容页。
- 不修改 API、i18n 字典、全局样式、Tailwind 配置或其他页面。
- 不运行 docker、build、npm 命令，不做 git commit/push。

## 3. 用户故事

1. 作为代码集详情页用户，我希望详情页顶部能清楚展示代码集名称、语言、可见性和关键统计，以便快速理解当前对象状态。
2. 作为分析人员，我希望所有原有标签页入口和 active 状态不变，以便重构后仍能进入所有分析视图。
3. 作为使用中英双语界面的用户，我希望新增或调整的展示文本仍按当前 locale 呈现，以便界面语言一致。
4. 作为维护者，我希望共享组件导出和签名不变，以便其他标签页不会因 shell 视觉重构而损坏。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 指定的三个 shell 文件、HF 设计系统文档、两个 HF tab 参考实现。
- 系统输入: `api.projects.get`、`api.jobs.list`、`api.artifacts.status`、`api.space.profileCard` 等现有查询结果。
- 依赖输入: `@/components/hf/Tag`、`@/components/hf/EmptyState`、现有 shadcn `Button/Card/Badge/Skeleton`。

### 4.2 输出

- 页面输出: HF 化的代码集详情实体头、水平 tab nav、overview 卡片/空状态/状态列表。
- 数据输出: 无新增数据输出。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- codeset detail layout shell。
- codeset overview/main tab。
- codeset detail 共享展示组件。

### 5.2 涉及接口

- 无接口变更，仅沿用现有 API 查询。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据结构或存储变更。

### 5.5 涉及部署/运维

- 无部署脚本或运行时配置变更。

## 6. 约束条件

- 技术约束: Next.js + Tailwind；优先复用 `@/components/hf/`；不改 tab 内容页。
- 时间约束: 当前任务内完成最小闭环。
- 兼容性约束: `_components.tsx` 导出和签名保持兼容；所有 tab href 保持不变。
- 安全/权限约束: 不改鉴权、权限、可见性业务逻辑。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| layout 头部新增查询展示导致全内容页高度/滚动受影响 | files/graph/space 等满屏页滚动异常 | 中 | 保留现有 `isFullContentPage` 的 flex/overflow 父链，只调整 shell 区域样式 |
| tab link 遗漏或 active 逻辑变化 | 用户无法进入某些分析页面 | 低 | 不改 tabs 数组 href，不改 graph/agent 子路由激活规则 |
| `_components.tsx` 改签名 | 下游标签页编译失败 | 低 | 仅改 class 和内部视觉，不改 props/export |
| 去金不彻底 | 与 HF 亮底黑主按钮目标不一致 | 中 | 将 amber/yellow 主题 class 收敛为 neutral/slate，保留红绿蓝语义状态色 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 详情 layout HF 化 | 页面有实体头、语言 Tag、可见性、关键统计、右侧操作、HF 风格 tab nav | 1 |
| AC-2 | tab/link 全保留 | overview/graph/files/space/lexicon/qa/agent/profile href 与现状一致，graph/agent 子路由 active 逻辑保留 | 2 |
| AC-3 | overview 功能不丢 | 上传、触发分析、分析选项、产物重跑、项目画像、时间线数据与动作保留 | 2 |
| AC-4 | i18n 保留 | 原有 i18n key 继续使用，新增文本按 `locale === 'zh'` 分支双语显示 | 3 |
| AC-5 | 共享组件兼容 | `_components.tsx` 导出名称和 props 签名不变 | 4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，用户已明确修改边界与禁跑命令。
- 是否存在阻塞: 无。
