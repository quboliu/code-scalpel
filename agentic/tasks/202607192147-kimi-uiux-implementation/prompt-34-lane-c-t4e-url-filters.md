# Kimi K3 主导任务：T4-E `/tasks/all` 与 `/doc-collections` URL 深链筛选

Model/task: 你是 Kimi Code K3。本轮由你主导实现 T4-E 页面级精修；Codex 只做边界、审计和最终验收。请在当前 worktree 的新 lane 分支上完成代码、测试与报告，不要只输出设计。

## 当前分支与模型

- 使用模型：`kimi-code/k3`
- 本轮 lane 分支：`feat/202607192147-kimi-uiux-lane-c-t4e-url-filters`
- 基线：`bf1ab4169afc5e3e82789fb23e31d83d280d59a7` 加本 prompt 准备 commit
- 不得切回、merge、rebase、push、reset main。

## 读取范围

只读以下文件/目录：

- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 中 T4-E/P38/P15 相关段落。
- `src/app/(dashboard)/tasks/all/page.tsx`
- `src/__tests__/tasks/all-page.test.tsx`
- `src/lib/tasks/types.ts`
- `src/lib/tasks/task-kind-registry.ts`
- `src/lib/tasks/useUnifiedTasks.ts`
- `src/components/hf/FilterRail.tsx`
- `src/components/tasks/task-row.tsx`
- `src/components/tasks/unified-task-source-health.tsx`
- `src/app/(dashboard)/doc-collections/page.tsx`
- `src/app/(dashboard)/doc-collections/_components/use-doc-library.tsx`
- `src/app/(dashboard)/doc-collections/_components/doc-library-row.tsx`
- `src/app/(dashboard)/doc-collections/_components/doc-preview-rail.tsx`
- `src/app/(dashboard)/doc-collections/_components/doc-toolbar.tsx`
- `src/app/(dashboard)/doc-collections/_components/doc-filter-rail.tsx`
- `src/app/(dashboard)/doc-collections/_components/doc-filter-chips.tsx`
- `src/app/(dashboard)/doc-collections/_components/doc-collections-model.ts`
- `src/__tests__/doc-collections/tag-color.test.ts`
- 只为测试 mock 类型可读 `src/lib/api` 的导出类型；不要改 API。

## 写入范围

只允许修改/新增：

- `src/app/(dashboard)/tasks/all/page.tsx`
- `src/__tests__/tasks/all-page.test.tsx`
- `src/app/(dashboard)/doc-collections/page.tsx`
- `src/app/(dashboard)/doc-collections/_components/use-doc-library.tsx`
- 可新增一个 doc collections 页面 URL 测试：`src/__tests__/doc-collections/page-url-state.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4e-url-filters.md`

不要修改 messages、package/lockfile、OpenAPI、Studio、后端、Docker、部署文件、Tack 页面、Paradigms 页面、shared hf 组件、task-row、FilterRail、doc row/rail/toolbar/chips 组件。

## 禁止事项

- 不启动/停止任何服务；不要触碰 `:3000`。
- 不部署、不构建镜像、不执行 Docker。
- 不运行浏览器/e2e。
- 不使用 subagent。
- 不提前实施 T6/T8/T9 后续范围：不要做 SearchInput、虚拟化、stopTask mutation、SelectionActionBar、doc 预览移动抽屉、筛选 UI 改版或文案 i18n 收编。
- 不用 `window.location`；App Router 中使用 `useSearchParams`/`useRouter`。

## 目标 A：`/tasks/all` 过滤条件全周期入 URL

现状事实（Codex 已核）：

- 页面已有 `<Suspense>` 壳。
- `STATUS_OPTIONS` 位于 `src/app/(dashboard)/tasks/all/page.tsx` 顶部，包含 `all/running/pending/success/failed/stalled/cancelled`。
- 当前只从 `useSearchParams().get('kind')` 读一次初始 kind；`status/language/query` 均为本地 state，Pill/FilterRail/search 后续变化不会写回 URL。

实现要求：

1. URL 是筛选状态唯一真源：
   - `kind`：支持一个或多个可见 `TaskKind`。推荐编码为逗号分隔，例如 `?kind=agent,routine`；读取时也兼容重复参数 `?kind=agent&kind=routine`，去重并只保留 `isVisibleTaskKind` 为真的值。
   - `status`：只接受 `running/pending/success/failed/stalled/cancelled`。缺失、`all` 或非法值一律派生为 `all`。
   - `language`：缺失、空值或 `all` 派生为 `all`；其它字符串保留为当前语言筛选值。
   - `q`：搜索词，缺失派生为空字符串。
2. 所有筛选操作只通过 `router.replace(..., { scroll: false })` 更新 URL：
   - 切换 kind；
   - 状态筛选；
   - language 筛选；
   - search 输入变化；
   - chip 删除；
   - clear all。
3. `filtersOpen` 仍是本地 UI state，不进入 URL。
4. 其它 query 参数必须保留；只更新/删除 `kind/status/language/q`。
5. 默认值不写入 URL：空 kind 删除 `kind`；status=`all` 删除 `status`；language=`all` 删除 `language`；空搜索删除 `q`。
6. guarded equality：如果 next query 与当前 query 完全相同，不调用 `router.replace`，防止循环/无效导航。
7. 非法参数只派生回默认显示，不在 render/effect 中自动 replace 清洗。

## 目标 B：`/doc-collections` 预览选中入 URL

现状事实（Codex 已核）：

- `DocCollectionsPage` 只用 `useRouter`。
- `useDocLibrary` 内部用本地 `selectedDocId`，`selectDoc` 只是 `setSelectedDocId`。
- `DocLibraryRow` 的 `onMouseEnter/onFocus` 调 `onPreview`，页面传 `library.selectDoc(entry.doc.id)`。

实现要求：

1. URL 参数 `doc=<document id>` 表示预览选中文档。
2. 页面从 `useSearchParams` 派生 `doc`，并把它作为外部选择意图传给 `useDocLibrary`。
3. `useDocLibrary` 必须保持当前 fallback 行为：
   - feed 为空时 selected 为 `null`；
   - URL doc 有效且存在于当前 feed 时选中它；
   - URL doc 缺失/非法/当前 feed 不含该 id 时，视觉上回落到 `feed[0]`；
   - 不要在 render 后自动清洗非法 `doc`。
4. 用户 hover/focus 某行预览时，通过 `router.replace(..., { scroll: false })` 写入 `doc=<id>`，保留其它 query 参数。
5. 打开正文 `router.push('/doc-collections/<id>')` 行为保持。
6. 不改变 preview rail 的 open/close 本地状态，不提前做移动抽屉。

## 测试要求

扩展/新增 Vitest，至少覆盖：

### `src/__tests__/tasks/all-page.test.tsx`

- `?status=failed` 只显示 failed 任务，failed FilterRail item selected。
- 非法 `?status=bogus` 回落 all，且 render 后不调用 `router.replace`。
- `?kind=agent,routine&status=running&language=ts&q=abc` 能同时派生并过滤。
- 点击 status/kind/language/search/clear all 会用 `router.replace` 写入或删除对应 query，且保留无关 query。
- guarded equality：对当前已选默认/同值的操作不重复 replace。

### doc collections URL 测试

- `?doc=doc-2` 初始预览选中第二篇文档，并触发对应 preview 查询 key/标题。
- hover/focus 第一篇文档时 `router.replace('/doc-collections?doc=doc-1', { scroll:false })`；若原 query 有其它参数则保留。
- 非法 `?doc=missing` 视觉回落第一篇，不自动 replace。
- 正文打开仍 `router.push('/doc-collections/<id>')`。

测试可以 mock 子组件，但必须真实覆盖页面/Hook 的 URL 派生与 replace 调用。不要只测纯函数。

## 报告要求

新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4e-url-filters.md`，用华文（新加坡中文），包含：

- 写入文件清单；
- `/tasks/all` query contract；
- `/doc-collections` query contract；
- guarded equality 与非法参数不自动清洗的理由；
- 测试/类型/ESLint/扫描结果；
- 边界声明：未部署、未触碰 `:3000`、未改 main、未实施后续 T6/T8/T9 范围；
- 偏差披露：如有任何读/写范围偏差、失败命令、测试首轮失败，必须如实写。

## 自检命令

请运行并在报告中记录结果：

- `npm run test -- src/__tests__/tasks/all-page.test.tsx`
- 新增 doc collections 测试文件（若存在）：`npm run test -- src/__tests__/doc-collections/page-url-state.test.tsx`
- `npm run typecheck`
- `npx eslint src/app/'(dashboard)'/tasks/all/page.tsx src/app/'(dashboard)'/doc-collections/page.tsx src/app/'(dashboard)'/doc-collections/_components/use-doc-library.tsx src/__tests__/tasks/all-page.test.tsx src/__tests__/doc-collections/page-url-state.test.tsx`
- `git diff --check`
- 扫描生产代码不得命中 `window.location` 或同步 URL 清洗 effect。

完成后在终端总结：

- Kimi session id；
- 改动文件；
- 运行命令与结果；
- 是否有偏差；
- 是否仍有后台 Kimi 进程。
