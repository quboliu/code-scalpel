# T3-C `/codesets/[id]/files` 加载与错误态实现报告

## 写入文件

- `src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserLoadingStates.tsx`
- `messages/{en,zh,ja,ko,ru,zh-TW}.json`
- `src/__tests__/file-browser-loading-error.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t3c-files-loading-error.md`

## 范围修正

冻结计划把 T3-C 白名单写成只改 `FileBrowserViewport.tsx`，但实际源码中树 loading/error 分支在 `FileBrowserSidebar.tsx`，内容 loading/error 分支在 `FileBrowserViewport.tsx`，底层 React Query 的 `refetch` 只存在于 `use-file-browser-page.ts` 内部，`page.tsx` 也未下传重试回调。因此一文件白名单无法实现 P09 #1 要求的树/内容同构骨架与 ErrorState 重试。

本轮按最小真实范围实现，没有进入 T7-H/T7-I 后续范围。

## 实现摘要

- 新增本页私有 `FileBrowserLoadingStates.tsx`，提供 `TreeLoadingSkeleton` 与 `ContentLoadingSkeleton`。
- 树骨架保留 sidebar tab header，由 explorer 内容区渲染 260px 树形结构、过滤区、图谱过滤行和缩进文件行。
- 内容骨架保留既有 `TabBar`、`BreadcrumbNav` 与底部 status bar，由中间内容区渲染 editor 式 gutter 和代码行。
- 两个 loading skeleton 均使用 `role="status"`、`aria-busy="true"`、翻译 `aria-label`，动画只使用 `motion-safe:animate-pulse`。
- 树错误与内容错误均迁移到共享 `ErrorState`，并带真实 retry 按钮。
- `use-file-browser-page.ts` 保留 query key、enabled、staleTime 和导航逻辑，只暴露 `treeRefetch` 与 `contentRefetch` 安全包装函数。

## i18n

六语言仅在 `files` namespace 新增 5 个 key：

- `files.contentLoadErrorDescription`
- `files.loadingContentAriaLabel`
- `files.loadingTreeAriaLabel`
- `files.retry`
- `files.treeLoadErrorDescription`

未删除、重命名或移动任何既有 key。

## 测试与自检

Codex 将执行：

- `npm run test -- src/__tests__/file-browser-loading-error.test.tsx`
- `npm run typecheck`
- `npx eslint ...`
- 六语言 key 深比较
- `git diff --check`

## 边界声明

- 未触碰 `package.json`、lockfile、API client、共享 `ErrorState`、`components/file-browser/**`、全局 CSS。
- 未做 resizable panels、移动抽屉、topbar 新入口、沉浸模式、FileTree 键盘/ARIA、tab scroll/anchor、CodeMirror history 或快捷键帮助。
- 未启动/停止服务，未触碰 `:3000`，未执行 Docker 或部署。
- Kimi K3 本轮贡献了正确设计判断，但未落盘实现；Codex 在中止 Kimi session 后完成代码与测试。
