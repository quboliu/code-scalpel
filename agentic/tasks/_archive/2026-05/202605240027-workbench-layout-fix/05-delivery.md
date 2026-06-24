# 05 - 交付总结与闭环

- Task ID: 202605240027-workbench-layout-fix
- 日期：2026-05-24

## 变更说明

- 改动文件：
  - `web/app/src/components/layout/immersive-mode.tsx`
  - `web/app/src/app/(dashboard)/workbench/layout.tsx`
- 改动内容：
  - 在 `isFullWidthPath` 中新增 `segments.includes('draw')`，并补充注释 `'/workbench/draw'` 条目。
  - 将 Workbench layout 直接改为透传容器：`<div className="flex h-full min-h-0 flex-1 flex-col">{children}</div>`。
  - 删除 layout 中不再使用的 `Link`、`usePathname`、`useI18n`、`cn`、tabs 配置、`isTabActive`，使高度链路直接传递给子页。
- 设计目标达成：
  - `draw` 进入全宽布局，避免默认容器限制导致高度坍缩。
  - 去掉冗余顶部 Tab，避免占用 4 个 tab 的额外垂直空间。
- 兼容性与限制：
  - 未修改 `DrawShell`/`ResizableShell`/`draw/*`、`i18n.tsx`、`/workbench/page.tsx`、`/workbench/{doc,code}/page.tsx`。
  - 仅影响 `/workbench` 路由布局分支。
- 回滚方案：
  - 恢复 `isFullWidthPath` 中 `segments.includes('draw')` 这一项。
  - 恢复原 `web/app/src/app/(dashboard)/workbench/layout.tsx` 的 Tab 版本并恢复 i18n 调用。

## 闭环验收

- AC1：`/workbench` 顶栏不再显示 Overview/Draw/Doc/Code Tab
  - 进度：✅ 代码已移除
  - 证据：`workbench/layout.tsx` 当前仅保留 children 容器透传。
- AC2：`/workbench/draw` 进入全宽主内容区
  - 进度：✅ 代码实现就位（`isFullWidthPath` 加入 `draw`）
  - 证据：`web/app/src/components/layout/immersive-mode.tsx` 条件已含 `draw`
- AC3：总览及 doc/code 页面访问不受影响
  - 进度：⏳ 等待运行时验收
  - 证据：本次未完成前端运行时 curl 校验，需在具备运行环境后复测。
- AC4：`npx tsc --noEmit`、`npx vitest run`
  - 进度：✅ 通过
  - 证据：tsc Exit 0；vitest 12 files / 81 passed
- AC5：容器镜像重建与 HTTP 验收
  - 进度：❌ 未闭环
  - 证据：`docker compose up -d --build frontend` 因权限失败；服务未启动导致所有 curl 返回 000。

## 待发布风险与建议

- 风险：运行时验收链路未在本机完成，无法证明页面高度与 tab 隐藏的可见结果。
- 建议：请在具备 Docker 权限的环境执行部署与以下命令后复测：
  1. `cd deployments && docker compose up -d --build frontend`
  2. `curl /`, `/workbench`, `/workbench/draw`, `/workbench/doc`, `/workbench/code`, `/draw`
  3. `curl -s http://localhost:3000/workbench/draw | grep -n "workbench.tabOverview\|workbench.tabDraw\|workbench.tabDoc\|workbench.tabCode`

## 浏览器待用户验（关键症状级）

- 进入 `/workbench/draw`：确认无顶部 Tab，且 DrawShell 区域不再出现明显上下空白。
- 进入 `/workbench`：确认保留总览卡片入口且不展示旧 Tab。

