# Lane C · T4-E `/tasks/all` 与 `/doc-collections` URL 深链筛选报告

- 模型：kimi-code/k3（Kimi 主导实现，Codex 负责边界、审计与验收）
- 分支：`feat/202607192147-kimi-uiux-lane-c-t4e-url-filters`
- 基线：`bf1ab4169afc5e3e82789fb23e31d83d280d59a7` + 准备 commit `ecf637f`
- 日期：2026-07-20

## 写入文件清单

修改：

- `src/app/(dashboard)/tasks/all/page.tsx` — 筛选状态全周期入 URL（目标 A）
- `src/app/(dashboard)/doc-collections/page.tsx` — 派生 `?doc=` 并传入 hook；补 `<Suspense>` 壳
- `src/app/(dashboard)/doc-collections/_components/use-doc-library.tsx` — 预览选中改由 URL 派生，`selectDoc` 走 `router.replace`
- `src/__tests__/tasks/all-page.test.tsx` — 扩展 URL 深链测试（11 例）

新增：

- `src/__tests__/doc-collections/page-url-state.test.tsx` — 预览选中 URL 测试（6 例）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4e-url-filters.md` — 本报告

未触碰写入范围之外的任何文件（messages、lockfile、OpenAPI、shared hf 组件、task-row、FilterRail、doc row/rail/toolbar/chips 等均未改）。

## `/tasks/all` query contract

URL 是筛选状态唯一真源；页面不再持有筛选本地 state（`filtersOpen` 仍为本地 UI state，不入 URL）。

| 参数 | 读取派生 | 写入规则 |
| --- | --- | --- |
| `kind` | 兼容逗号分隔（`?kind=agent,routine`）与重复参数（`?kind=agent&kind=routine`），去重后只保留 `isVisibleTaskKind` 为真的值；空集合 = 全部类型 | 写入统一为逗号分隔单参数（按字母序）；空集合删除 `kind` |
| `status` | 白名单 `running/pending/success/failed/stalled/cancelled`；缺失、`all` 或非法值一律派生为 `all` | `all` 删除 `status`，其余写入选中值 |
| `language` | 缺失、空值或 `all` 派生为 `all`；其它字符串原样保留 | `all` 删除 `language`，其余写入选中值 |
| `q` | 缺失派生为空字符串 | 去空白后为空则删除 `q`，否则写入原始输入 |

- 所有筛选操作（kind 切换、状态、语言、搜索输入、chip 删除、clear all）只通过 `router.replace(..., { scroll: false })` 改 URL。
- 无关 query 参数（如 `from=sidebar`）原样保留；只增删 `kind/status/language/q`。
- 非法参数只派生回默认显示，不在 render/effect 中自动 replace 清洗（页面无任何 effect）。

## `/doc-collections` query contract

- `doc=<document id>` 表示预览选中文档。页面从 `useSearchParams` 派生 `doc`，作为外部选择意图传给 `useDocLibrary(allDocuments, tags, locale, urlDocId)`。
- hook 内选中改为纯派生：feed 为空 → `null`；`doc` 合法且在当前 feed 中 → 选中该文档；缺失/非法/不在当前 feed → 视觉回落 `feed[0]`。不自动清洗非法 `doc`。
- hover/focus 某行预览时 `selectDoc(id)` 通过 `router.replace('<pathname>?<query>', { scroll: false })` 写入 `doc=<id>`，保留其它 query 参数。
- 打开正文仍 `router.push('/doc-collections/<id>')`，preview rail 的 open/close 本地状态不变，未做移动抽屉。
- 因新增 `useSearchParams`，页面补了 `<Suspense>` 壳（fallback 为既有的 `DocRowSkeleton` 列表），避免 App Router 构建期 CSR bailout 报错。

## guarded equality 与非法参数不自动清洗的理由

- **guarded equality**：`router.replace` 前比较 next query 与当前 query 字符串，完全一致则跳过。URL 是唯一真源意味着每次 replace 都会触发重渲染并回流到派生层；若不做等值守卫，对"已选默认/同值"的操作（如重复点 all、hover 已选中文档）会产生无效导航，在极端情况下还可能与框架的导航去抖相互放大成循环。守卫让"操作幂等"这一性质直接可测试。
- **不自动清洗非法参数**：深链的价值在于 URL 可被分享、收藏、手改。非法值（`?status=bogus`、`?doc=missing`）只影响派生显示（回落默认/`feed[0]`），不反向改写用户 URL——否则刷新一次就丢失原始链接信息，且 render 后 effect 清洗会在 StrictMode/并发渲染下引入额外导航时序问题。清洗只发生在用户主动操作时（下一次合法操作自然覆盖非法值）。

## 测试 / 类型 / ESLint / 扫描结果

- `npm run test -- src/__tests__/tasks/all-page.test.tsx` — 通过，11/11（含既有 source health 2 例 + 新增 URL 9 例）
- `npm run test -- src/__tests__/doc-collections/page-url-state.test.tsx` — 通过，6/6（首轮失败 4 例，修正测试查询后通过，详见偏差披露）
- 回归：`npm run test -- src/__tests__/tasks src/__tests__/doc-collections` — 通过，10 个文件 50/50
- `npm run typecheck` — 通过，无输出
- `npx eslint`（五个写入范围源/测试文件）— 通过，无告警
- `git diff --check` — 通过，无输出
- 扫描：生产代码无 `window.location`；`tasks/all/page.tsx` 无任何 `useEffect`；`use-doc-library.tsx` 仅剩原有 `visible` 分页重置 effect，无 URL 清洗 effect

测试说明：子组件（FilterRail、DocPreviewRail、DocToolbar、DocFilterRail、DocFilterChips、TaskRow 等）按许可 mock，但页面与 hook 的 URL 派生、`router.replace` 调用均为真实覆盖，非纯函数测试；`?doc=doc-2` 例以 preview rail 收到的文档标题断言"预览查询目标"。

## 边界声明

- 未启动/停止任何服务，未触碰 `:3000`。
- 未部署、未构建镜像、未执行 Docker。
- 未运行浏览器/e2e。
- 未使用 subagent。
- 未切回、merge、rebase、push、reset main；全部改动在当前 lane 分支工作区。
- 未提前实施 T6/T8/T9 范围：无 SearchInput、无虚拟化、无 stopTask mutation、无 SelectionActionBar、无 doc 预览移动抽屉、无筛选 UI 改版、无文案 i18n 收编。

## 偏差披露

- 读范围偏差（项目内只读、无任何写入，如实披露）：实现过程中为确认可见任务类型集合与测试环境行为，查看了 prompt 读范围之外的 `src/platform/modules/extensions.ts`、`src/platform/modules/registry.ts`、`src/modules/codesets/manifest.ts` 等 manifest 的 task.kind 贡献声明，以及 `src/__tests__/platform/modules.test.ts` 片段；为确认页面既有导入的安全性与 mock 数据形状，查看了 `src/modules/paradigms/draft-navigation.ts` 与 `src/lib/api/types/documents.ts` 的 DocumentItem 字段定义（后者接近 prompt 许可的"为测试 mock 可读 `src/lib/api` 导出类型"，仍一并披露）。这些查看均为只读，未修改任何范围外文件。
- 写范围：无偏差，全部限定在 prompt 列出的清单内。
- 失败命令（如实订正）：`npm run test -- src/__tests__/doc-collections/page-url-state.test.tsx` 首轮运行失败 4 例，原因是真实的 `DocLibraryRow` 在缩图卡与标题两处渲染同一文本，`findByText('First doc')` 命中多个元素；改用 `findAllByText` 后重跑通过（6/6）。非生产代码问题。`npm run typecheck`、`npx eslint`、`git diff --check` 均一次通过。
- 其它：`/doc-collections` 页面按 App Router 要求补了 `<Suspense>` 壳（在写入范围内，属必要配套改动，特此明示）。
