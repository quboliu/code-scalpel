# 02 现状分析

## 文档信息

- Task ID: 202606211425-hf-codeset-detail-shell
- 需求标题: CodeSet 详情 Shell HF 化重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`
- 关键服务: `@/lib/api` 中 projects/jobs/artifacts/space 相关方法
- 关键页面: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 配置位置: 无配置参与

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` | 详情页面包屑、tab nav、满屏页父链 | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` | 概览页、上传/分析/产物状态/画像/时间线 | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/_components.tsx` | Studio/artifact 共享展示组件 | 是 |
| `web/app/src/app/(dashboard)/codesets/page.tsx` | HF 列表页金标准 | 否，只参考 |
| `docs/hf-design-system.md` | HF 化设计契约 | 否，只参考 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户打开 /codesets/[id] 或子路由
  -> layout.tsx 通过 useParams/usePathname 计算 codesetId、active tab，并查询 api.projects.get
  -> page.tsx 概览页查询 project/jobs/profile/artifact status
  -> 用户触发 upload dialog、analysis mutation、artifact rerun mutation
```

### 2.2 关键调用说明

- `layout.tsx` 使用 `api.projects.get(codesetId)` 取项目名称用于面包屑。
- `page.tsx` 使用 `api.jobs.list(projectId)` 统计成功/失败/运行中任务，并轮询任务。
- `page.tsx` 使用 `api.artifacts.status(projectId)` 展示产物状态并允许重跑。
- `page.tsx` 使用 `api.space.profileCard(projectId, locale)` 展示项目画像并可重新生成。

## 3. 当前实现机制

### 3.1 功能行为

- layout 在 immersive 模式只渲染 children。
- files/graph/space 子页被识别为满屏内容页，父容器使用 `flex-1 overflow-hidden`。
- tab 数组包含 overview、graph、files、space、lexicon、qa、agent、profile。
- graph tab 对 explorer/catalog/query/insights 子路由保持激活；agent tab 对 analysis 子路由保持激活。
- overview 包含项目页头、分析按钮及选项、上传按钮、任务统计、产物状态、项目画像、任务时间线。

### 3.2 关键逻辑

- 分析触发保留 409 `source_unchanged` 二次确认流程。
- Go 项目可选择 CHA/RTA/static/VTA，并可过滤标准库。
- 产物状态中 knowledge graph 走 `api.graph.rebuildLayout`，其他 track 走 `api.artifacts.rerunTrack`。
- profile rerun 成功后刷新 profile card 与 artifact status 查询。

### 3.3 已有保护/约束

- React Query query key 已分项目隔离。
- full-content 页父链已有注释，避免 SpaceShell 滚动被破坏。
- `_components.tsx` 导出被其他 tab 使用，不能改名或改 props。

## 4. 已知问题

- detail layout 缺少实体头，视觉不像 HF model detail。
- overview 页头与 layout 可重复承担项目名称，需要重构后避免双重强页头。
- 多处 amber/yellow 状态色与“去金”要求不一致。
- 共享组件卡片边框、背景、active tab button 和 HF 金标准页密度不完全一致。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Next.js client components。
- Tailwind class 视觉样式。
- `@/components/hf/Tag`、`@/components/hf/EmptyState`。

### 5.2 相关接口

- 无接口新增或变更。

### 5.3 相关配置

- 无配置变更。

### 5.4 相关表结构 / 存储结构

- 无数据库或存储结构变更。

## 6. 上下游影响

### 6.1 上游依赖

- API 返回 Project/Job/Artifact status/Profile card 的现有字段。
- i18n 现有 key。

### 6.2 下游影响

- 所有 codeset 子标签页都会被新的 layout frame 包裹。
- `_components.tsx` 的视觉变化会影响 studio/artifact 相关子页，但 props 契约保持不变。

## 7. 现状结论

- 当前方案是否满足需求: 不满足 HF model-detail shell 目标。
- 主要缺口: 缺实体头、tab active 风格不够 HF、overview 和共享卡片视觉不统一。
- 后续设计重点: 保持功能和路由契约不变，做 presentation-only 收敛。
