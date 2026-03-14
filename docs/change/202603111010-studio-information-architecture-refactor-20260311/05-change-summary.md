# 202603111010-studio-information-architecture-refactor-20260311 修改说明

## 改了什么

- 将 Studio 从单页重构为多级页面结构。
- 将 `/projects/[id]/studio` 改为真正的工作台首页。
- 新增：
  - `/projects/[id]/studio/runs/[runId]`
  - `/projects/[id]/studio/artifacts/[artifactId]`
- 抽出 Studio 共享组件与工具：
  - `web/app/src/app/(dashboard)/projects/[id]/studio/_components.tsx`
- 更新浏览器 smoke，使其覆盖首页、run 详情和 artifact 详情三层页面。

## 为什么这么改

- 原页面信息过载，既承担首页角色，又承担执行详情和产物详情角色，导致逻辑混乱、页面过长。
- 多级页面结构可以把“发起任务”“看执行过程”“看产物与修订”三件事明确分层。
- 同步更新 smoke，可以为后续继续重构提供稳定回归基线。

## 改动了哪些文件

- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/_components.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/runs/[runId]/page.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/artifacts/[artifactId]/page.tsx`
- `web/app/src/lib/i18n.tsx`
- `scripts/studio-browser-smoke.mjs`
- `docs/change/202603111010-studio-information-architecture-refactor-20260311/01-requirements.md`
- `docs/change/202603111010-studio-information-architecture-refactor-20260311/02-current-state.md`
- `docs/change/202603111010-studio-information-architecture-refactor-20260311/03-design.md`
- `docs/change/202603111010-studio-information-architecture-refactor-20260311/04-verification.md`
- `docs/change/202603111010-studio-information-architecture-refactor-20260311/05-change-summary.md`
- `docs/change/202603111010-studio-information-architecture-refactor-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：更新前端本地 smoke 断言与路径验证
- 接口变更：无
- 数据变更：无

## 是否需要回滚预案

- 需要，回退 Studio 页面结构与 smoke 断言即可

## 已知限制

- 本次仍未新增 artifacts list 独立页面，首页目前展示的是最近产物入口
- 首页与详情页已经明显分层，但后续还可以继续在 run/artifact 内部做更细的信息组织
- smoke 目前验证的是页面可达性与关键区块，不是所有按钮交互的全覆盖
