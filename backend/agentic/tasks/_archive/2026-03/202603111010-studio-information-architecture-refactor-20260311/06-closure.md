# 202603111010-studio-information-architecture-refactor-20260311 闭环说明

## 需求是否完成

已完成。

Studio 已从“一个大页面”重构为“首页 + run 详情 + artifact 详情”的多级结构，核心信息架构问题已明显改善。

## 验收项是否逐条满足

### 1. `/studio` 首屏明显更短、更聚焦

已满足。

- 首页只保留输入编排、模板快照、最近运行、最近产物与最近运行步骤
- content / report / activity / lineage 已不再堆在首页

### 2. 新增 run 详情页，能查看单次执行状态与 workflow

已满足。

- `run_detail.passed = true`
- 页面可展示 workflow、request payload、run metadata 和关联产物

### 3. 新增 artifact 详情页，能查看 content / report / activity / lineage

已满足。

- `artifact_detail.passed = true`
- 页面具备 content / report / activity 分区和 lineage 区块

### 4. 现有创建 run、反馈、修订、下载功能仍可用

已满足到最小验证标准。

- 创建 run 入口仍在首页
- 反馈、修订、下载已保留在 artifact 详情页
- 浏览器 smoke 已验证详情页可达

### 5. build 与 smoke 通过

已满足。

- `npm --prefix web/app run build` 通过
- `npm --prefix web/app run smoke:studio` 通过

## 验证证据

- 构建结果：
  - `/projects/[id]/studio`
  - `/projects/[id]/studio/runs/[runId]`
  - `/projects/[id]/studio/artifacts/[artifactId]`
- smoke 结果：
  - `.tmp/studio-smoke/studio-smoke-result.json`
- 页面抓取：
  - `.tmp/studio-smoke/logged-in-studio.html`
  - `.tmp/studio-smoke/run-detail.html`
  - `.tmp/studio-smoke/artifact-detail.html`

## 遗留问题

- artifact 详情页里的动作虽已保留，但 smoke 还没有逐个覆盖 feedback submit、revision submit、download click
- 首页目前仍然承担“最近 runs + 最近 artifacts”的双列表入口，后续还可以继续精简
- 后续若工作台能力继续扩大，可能需要补 artifacts list 专页与 run list 专页

## 上线建议/是否可发布

可以继续推进。

- 本次改动是纯前端 IA 重构，不涉及 API 变更
- 已通过 build 和浏览器 smoke
- 适合作为下一轮视觉与交互优化的基础版本

## 后续待办

- 继续做你刚才提到的视觉与页面层级优化，让详情页也更有区分度
- 视需要新增 artifacts list / runs list 专页
- 把详情页中的关键动作逐步纳入浏览器 smoke
