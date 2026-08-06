# Kimi K3 执行包：T3-C `/codesets/[id]/files` 加载/错误/重试同构

Model/task: 使用 `kimi-code/k3` 在一个全新短 session 中实现 T3-C。Codex 已确认冻结计划 `T3-C P09 #1` 的原白名单不完整：真实树加载/错误在 `FileBrowserSidebar.tsx`，内容加载/错误在 `FileBrowserViewport.tsx`，重试能力需要从 `use-file-browser-page.ts` 暴露并由 `files/page.tsx` 下传。

工作目录：
`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

分支与起点：
- 当前必须位于 `feat/202607192147-kimi-uiux-lane-c-t3c-files-loading-error`
- 起点必须是集成 commit `89177ebe9178f8a57c7ee74d2f359b1a804206f0`
- 开始写入前先只读确认 `git status --short` 没有非预期改动。

允许读取：
- `src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`
- `src/components/hf/ErrorState.tsx`
- `src/components/file-browser/**` 中与当前 props/types 直接相关的文件，只读。
- `messages/{en,zh,ja,ko,ru,zh-TW}.json` 的 `files` namespace。
- 既有测试范例：`src/__tests__/graph-loading.test.tsx`、`src/__tests__/hf/error-state.test.tsx`、与本页测试需要的最小 testing-library/vitest pattern。

允许写入（严格白名单）：
- `src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
- `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`
- 可新增：`src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserLoadingStates.tsx`
- `messages/{en,zh,ja,ko,ru,zh-TW}.json`
- 可新增：`src/__tests__/file-browser-loading-error.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t3c-files-loading-error.md`

禁止：
- 不得写任何不在白名单内的文件。
- 不得修改 `package.json`、lockfile、配置、CSS 全局文件、API client、共享 `ErrorState`、`components/file-browser/**`。
- 不得启动/停止服务，不得触碰 `:3000`，不得运行 Docker，不得部署。
- 不得做 T7-H/T7-I 范围：禁止 resizable panels、移动抽屉、topbar 新按钮、沉浸模式行为、`--fb-*` token 重构、FileTree 键盘/ARIA 重构、tab scroll/anchor 保持、CodeMirror history 改造、快捷键帮助。
- 不得改变路由 URL 语义、query key、staleTime、enabled 条件、自动选中文件逻辑、图谱 filter 逻辑、Cody page context。
- 不得使用 `--auto`、`--yolo`、`--plan`。

实现目标：
1. 树加载态：`FileBrowserSidebar` 的 explorer loading 从单行文字升级为与 260px sidebar 成品同构的骨架，保留 tab header 区域；使用 `role="status"`、`aria-busy="true"`、翻译后的 `aria-label`；动画只允许 `motion-safe:animate-pulse`。
2. 内容加载态：`FileBrowserViewport` 的 content loading 从居中文本升级为与 editor/content 区同构的骨架，保留 tab bar、breadcrumb、底部 status bar 的整体框架；同样有 `role="status"`、`aria-busy`、翻译 `aria-label`、reduced-motion 合规。
3. 错误态：树错误与内容错误都改用 `src/components/hf/ErrorState.tsx`，variant 用 `inline` 或局部容器中的 `page`，必须带真实重试按钮。
4. 重试能力：在 `use-file-browser-page.ts` 里保留现有查询契约，但暴露 `treeRefetch` 与 `contentRefetch` 的安全包装函数，传给 page，再传给 Sidebar/Viewport。`ErrorState.onRetry` 类型是 `() => void`，如果底层 refetch 返回 Promise，用 `void query.refetch()` 包装。
5. i18n：六语言只新增必要的 `files.*` key。推荐 key：
   - `files.loadingTreeAriaLabel`
   - `files.loadingContentAriaLabel`
   - `files.retry`
   - `files.treeLoadErrorDescription`
   - `files.contentLoadErrorDescription`
   不得删除或重命名既有 key。
6. 测试：新增 `src/__tests__/file-browser-loading-error.test.tsx`，至少断言：
   - tree loading 渲染 status、aria-busy、翻译 label、motion-safe pulse，且不是单行纯文本态；
   - content loading 渲染 status、aria-busy、翻译 label、editor/content 骨架；
   - tree error 使用 `role="alert"`，点击 retry 调用 tree retry；
   - content error 使用 `role="alert"`，点击 retry 调用 content retry；
   - `useFileBrowserPage` 暴露的 retry props 被 `page.tsx` 下传（可通过组件 mock 或页面渲染测试实现）。

验收命令（如运行，必须串行，不要并行 CPU 重任务）：
- `npm run test -- src/__tests__/file-browser-loading-error.test.tsx`
- `npm run typecheck`
- `npx eslint src/app/(dashboard)/codesets/[id]/files/page.tsx src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserSidebar.tsx src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserLoadingStates.tsx src/__tests__/file-browser-loading-error.test.tsx`
- `git diff --check`

报告要求：
在 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t3c-files-loading-error.md` 写华文报告，包含：
- 实际写入文件清单；
- 为什么冻结计划的一文件白名单不足；
- 树/内容 loading 与错误态的源码证据；
- i18n 新增 key 六语言对账；
- 测试与自检结果；
- 明确声明没有触碰 T7-H/T7-I 后续范围、没有服务/端口/部署副作用。

完成前自检：
- `git status --short` 只允许出现白名单文件。
- `rg -n "TODO|TBD|PLACEHOLDER|略|后续再说" <新增/修改文件>` 不得命中未解决占位。
- 终端最终输出 session id、写入文件、测试结果、是否有任何偏离。
