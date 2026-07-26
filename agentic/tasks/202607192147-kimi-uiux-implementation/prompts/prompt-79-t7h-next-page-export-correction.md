# T7-H 修正：Next App Router page export 约束

继续**同一 Kimi K3 会话**的 T7-H 修正，不开始新任务。

Codex 已独立运行验证：

- `npx vitest run src/__tests__/file-browser-loading-error.test.tsx src/__tests__/codesets/file-browser-uiux.test.tsx src/__tests__/hf/responsive-pane-drawer.test.tsx`：35/35 通过。
- 目标 ESLint：通过。
- `npm run typecheck`：失败，必须修复以下真实问题：

```text
.next/types/app/(dashboard)/codesets/[id]/files/page.ts(8,13): error TS2344:
Property 'FILES_SIDEBAR_MIN_PX' is incompatible with index signature.
Type '200' is not assignable to type 'never'.
```

原因：Next App Router 的 `page.tsx` 只能导出 default 和规定的 route segment exports；你为了测试导出的普通常量（`FILES_SIDEBAR_MIN_PX`、`FILES_SIDEBAR_MAX_PX`、`FILES_SIDEBAR_DEFAULT_PX`、`FILES_PAGE_LAYOUT_GROUP_ID`、`FILES_PAGE_THEME_VARS`）违反此约束。

## 严格写入白名单

只允许改动以下三个文件：

- `src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `src/__tests__/codesets/file-browser-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7h-file-browser.md`

不得创建新源文件、不得修改任何其他文件；`page.tsx` 保持页面级常量为**非 export**模块私有常量。不得把常量迁到额外文件（本修正不授权扩范围）。

## 修正要求

1. 从 `page.tsx` 移除所有上述普通常量的 `export`，保留行为、数值、主题映射与布局存储机制不变。
2. 改写 `file-browser-uiux.test.tsx`，不可再从该 `page.tsx` import 普通常量。测试应继续通过实际组件可观测行为/所捕获的真实 Group、Panel props 验证：
   - group id 为 `cs:files:page-layout:v1`；
   - side panel min/max/default 为 `200/420/260`；
   - real `useDefaultLayout` 仍针对 `react-resizable-panels:cs:files:page-layout:v1` 读写；
   - 页面根 style 仍有 `--fb-bg: hsl(var(--background))` 等 token 映射；
   - 全局 `FILE_BROWSER_THEME_VARS` 原值不变。
   不要退化为无断言的 class 快照。
3. 更新报告，删除「页面导出这些测试常量」的任何不实表述（若有）；准确补记这次 typecheck 修正。
4. 不运行 `npm`、`npx`、`node`、vitest、typecheck、build、服务、端口；不运行任何 Git 命令或 Git 写操作；不碰 `main`、不调用子 agent、不访问网络。

## 完成时

只简要回复：修正摘要、修改文件、未运行验证、请 Codex 复验。不要扩展范围。
