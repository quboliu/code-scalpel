# 04 验证

## tsc 自检

本 worktree 副本与主 checkout 均无 `web/app/node_modules`，无全局/本地 `tsc`，无法运行 `npx tsc --noEmit`。已跳过，转交组长在有依赖的环境复跑。

## 静态人工核对（已执行）

- 类型：`StudioAsset`、`StudioListAssetsResponse`、`api.studio.listAssets` 均在 `src/lib/api.ts` 确认存在，字段（kind/title/engine/status/has_unpublished_changes/updated_at）与使用一致。
- i18n：`useI18n`、`type Locale` 在 `src/lib/i18n.tsx` 确认导出；`t(key, vars?)` 签名匹配；新增 key 中英成对（`workbench.explorer.*` + `workbench.home.*`）。
- lucide 图标：`PanelLeftClose`、`PanelLeftOpen`、`RefreshCw`、`Network`、`FileText`、`Code2`、`Sparkles`、`Clock` 均在仓库其它文件已 import，确认 lucide-react 导出。
- 工具：`cn` from `@/lib/utils`（studio 页同款用法）。
- 主题 token：`accent` / `accent-foreground` 在 `globals.css` + `tailwind.config.js` 均定义，高亮可用。
- 路由约定：diagram → `/workbench/draw#load-diagram=<id>`、doc → `/workbench/doc?doc=<id>`，与 `studio/page.tsx` 的 `openAsset` 完全一致。
- 作用域：侧栏写在 `workbench/layout.tsx`，仅作用于 `/workbench` 段，不外溢到 market/codesets。

## 待组长动态验证

- 登录后 `/workbench` 双栏布局、点节点跳转、折叠把手、空/加载/错误态。
- 长内容子页（draw/doc）侧栏与主区滚动是否退化。
- `/market`、`/codesets`、`/studio` 不受影响。
