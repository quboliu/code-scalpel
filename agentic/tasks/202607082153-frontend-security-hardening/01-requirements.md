# 01 需求：前端安全与用户可感知止血

- Task ID: `202607082153-frontend-security-hardening`
- 范围：前端渲染错误兜底、SVG 注入消毒、`/api/draw/render` 鉴权入口、前端卫生清理。
- 硬护栏：走根本解；不改后端；不动 docker live stack；不 push；保留 slate/yjs 依赖清理现状；渲染类 DOM id 全局唯一。

## 交付目标

1. 新增局部 `ErrorBoundary`、dashboard 路由错误页、根 `global-error`、`not-found`、关键图页 loading 骨架；三大图视图与绘图预览局部崩溃不白屏。
2. 抽通用 SVG 消毒能力，5 个 `dangerouslySetInnerHTML` SVG 注入点全部先消毒；`dompurify` / `@types/dompurify` 显式入依赖。
3. `/api/draw/render` 未认证 POST 不再返回 200；鉴权口径对齐 `/api/cs` 的会话 cookie + CSRF。
4. Dockerfile runner 非 root；`vitest.config.ts` 空 `setupFiles` 和未使用依赖清理；逐项 grep 后删除 0 引用死代码。

## `/api/draw/render` 方案判定

实施前 grep 结果：

- `src/app/(dashboard)/workbench/draw/components/PreviewPanel.tsx` 直接调用 `/api/draw/render` 做服务端预览。
- `src/app/(dashboard)/workbench/draw/lib/engines/plantuml.ts` 导出 PlantUML SVG 时直接调用 `/api/draw/render`。
- `src/app/(dashboard)/workbench/draw/lib/engines/types.ts` / `registry.ts` / `plantuml.ts` 注释说明该入口是 draw workbench 的 PlantUML sidecar 代理。
- `/api/cs/render/{engine}` 仅在 `src/components/studio/editors/ServerRenderPreview.tsx` 使用，属于后端统一代理，不覆盖 draw workbench 的本地缓存与 sidecar 职责。

结论：走 **方案 B（补鉴权）**。`/api/draw/render` 有独立 PlantUML sidecar 代理与缓存职责，不能在不碰后端的前提下安全删除并迁移到 `/api/cs/render/{engine}`。
