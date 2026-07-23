# T8-I / P19：Paradigms 列表桌面端实施报告（Kimi K3）

- 批次：T8-I（P19 `/paradigms` 货架列表，仅桌面）+ B4 登记
- 分支：`feat/202607192147-kimi-uiux-lane-a-t8i-paradigms-list`
- 基线：`c48a1fce9b4e750d29762802be2afde692c81835`
- 范围纪律：未做、也不新增任何移动端/窄屏专属布局、抽屉、断点状态、加载更多或触摸交互；仅原样保留两处既有容器响应式 class（`sm:px-6 lg:px-8`，list-page.tsx:202、279）。

## 真实 API 事实（实施依据，未虚构）

- `api.paradigms.list(filters)`（src/lib/api/domains/paradigms.ts:43）仅接受 `target_kind?` 与 `origin?`，响应 `{ paradigms, total }`；后端无 `q` / `page` / `page_size`，前端未传这些字段、未改 API client/types。
- 版本与绑定为独立端点：`GET /paradigms/{id}/versions` → `{ versions, total }`，`GET /paradigms/{id}/links` → `{ links, total }`（字段名已核 src/lib/api-types.gen.ts:4298—4314）。
- 改造前 list-page.tsx 在 queryFn 内 `Promise.all(response.paradigms.map(hydrateShelfItem))`：全量范式 × 2 端点无界并发，且全部 settle 前首屏只有骨架（N+1 阻塞）。
- `mapWithConcurrency`（map-with-concurrency.ts，T4-A canonical）只被消费，未修改；未新造并发 helper。

## P19 六项逐条

### #1 消除 N+1 用户可见阻塞 —— 已完成

- queryFn 现在只调 `api.paradigms.list(filters)`（list-page.tsx:101—104），列表响应到达即渲染基础卡（标题/摘要/类型/出身/updated_at 均来自列表响应本身）。
- 模型层新增（model.ts:28—97）：
  - `ParadigmShelfListItem`：`linkCount?` / `currentVersionNo?` 未知即 `undefined`，`metaState: 'pending' | 'ready' | 'failed'`；
  - `baseShelfListItem`：安全初始卡，绝不含伪造值；
  - `fetchShelfItemMeta`：单卡两路独立结算（per-item `Promise.allSettled`，非全量列表），允许一路成功一路失败的局部已知；仅两路皆败标 `failed`；
  - `hydrateShelfListItems`：经 `mapWithConcurrency`（并发常量 `SHELF_META_CONCURRENCY = 4`）逐卡 `onPatch` 回调渐进写入，不等全量；单项失败只影响该卡。
- 竞争/生命周期安全：页面以 `hydrationRunRef` 批次号守卫（list-page.tsx:108—129），筛选变化、查询刷新、卸载后旧批次回调一律丢弃，不覆盖新列表。
- 诚实局部失败：失败卡保留基础信息，版本/绑定缺省不显示（既有卡面对 `undefined` 本就省略，未伪造 0/v0）；统计区出现「N 张卡片详情加载失败」+ 局部重试按钮，重试只重拉失败卡元数据（list-page.tsx:132—146），不动已成功列表。
- 排序稳定性：`updated` / `title` 排序与元数据无关，水合过程零跳动；`links` 排序按「已知 linkCount 降序优先、未知保持原相对顺序垫底」（model.ts:156—165），每个时间点都确定且稳定。

### #2 页头压缩 —— 已完成

- 不重做设计语言：h1 间距 `mt-5 → mt-3`、描述 `mt-1.5 → mt-1`、统计区 `mt-4 → mt-3`（list-page.tsx:211—220）；标题 → 描述 → 固定高度统计区 → 工具区层级不变。

### #3 SelectionActionBar —— 已完成

- 复用 canonical `SelectionActionBar`（未修改组件），挂在工具行与卡片网格之间的正常文档流（list-page.tsx:346—362），无 fixed/sticky。
- 真实计数（`formatCount` 收到真实 `selectedIds.size`）、本地化 region label / 清除按钮、融合主操作 `disabled` 阈值 `< 2`。
- 融合导航语义原样保持：`buildFusionHref(Array.from(selectedIds), '/paradigms')`，`ok` 则 `router.push`，`storage-unavailable` 走既有 error toast，`empty-selection` 静默（list-page.tsx:188—196）。
- 选择卫生：搜索 / targetKind / origin / sort 任一改变后，选择集合剪枝到当前可见 id（list-page.tsx:154—166）；剪空则操作条隐藏；退出选择模式与「清除」均清空选择，不留隐藏选择。
- 可访问性：模式开关补 `aria-pressed`；选择卡沿用卡件 `selectAriaLabel` 契约，并新增选中态可访问名（`deselectForFusion`）使状态在无障碍名称中准确；非选择模式仍打开既有 peek（未动卡件/抽屉）。

### #4 客户端搜索（300ms 防抖）—— 已完成

- 复用 canonical `SearchInput`（未修改组件），`aria-label` 与独立 `clearLabel` 均六语本地化。
- 即时输入值 + 300ms 防抖稳定值分离（list-page.tsx:89—93），仅稳定值参与筛选；匹配 `title` 与 `summary`，`toLowerCase` 普通字符串包含（大小写/locale 安全）。
- 未调用不存在的后端 `q`；搜索不进 URL（URL 唯一真源仅 `sort`）。
- 搜索无结果有独立空态（`emptySearchTitle`）+ 清除搜索操作。

### #5 排序 Select + `?sort=` 深链 —— 已完成

- 原生 `Select`（与类型筛选同款 pill 样式），三档：`updated`（默认）/ `title` / `links`。
- URL 语义（list-page.tsx:69—87）：
  - 派生即校验：`parseShelfSortParam`（model.ts:112—118）——缺省不 dirty；合法非默认（title/links）内存恢复且不 dirty；非法值与显式默认 `sort=updated` 均 dirty；
  - dirty 时 `router.replace(..., { scroll: false })` 删除 `sort` 参数，保留全部无关 query（如 `view`、`paradigm` 深链）；清理后条件不再成立，幂等收敛；
  - 切换排序写 URL：默认 `updated` 不落 URL，未变化跳过；浏览器前进/后退经 `useSearchParams` 派生自动恢复。
- `title` 用 `localeCompare(title, locale)`；所有分支同值返回 0，依赖稳定排序回退输入序。

### #6 统计区恒定高度与诚实口径 —— 已完成

- 统计区容器始终渲染，`min-h-5 leading-5`（list-page.tsx:220）：loading 显示「加载中…」、error 留白（下方有错误块）、empty 诚实显示服务端 `total=0`、部分水合显示「正在补充卡片详情…」、失败显示计数+重试——高度不随数字/内容跳动。
- 口径诚实：主数字为服务端 `total`（`paradigms.space.statParadigms`）；搜索激活时追加「显示 M 条中的 N 条」（`filteredOfLoaded`），明确区分客户端筛选结果与已载入集合；未拉取/水合失败从不伪装成零。

## B4 登记（不阻塞）

- `docs/backend-requests.md` 末尾追加「B4 · Paradigms 列表服务端搜索与分页（202607192147 T8-I 登记）」：说明前端 v1 客户端过滤 + N+1 限制，请求 `GET /paradigms` 可选 `q`（title/summary 大小写不敏感、与现有过滤 AND）、`page` / `page_size`（含默认值与上限），并明确 `total` 口径、分页生效域、不传参完全兼容、默认排序文档化与 tie-break、可选的列表内联 `link_count` / `current_version_no`；附后端落地后的前端切换方式。既有条目零改动（纯 append）。

## 六语 i18n

- 新增 17 个 key，全部位于 `paradigms.shelf.*`，六语（en/zh/zh-TW/ja/ko/ru）严格同构：`searchLabel`、`searchPlaceholder`、`clearSearch`、`sortLabel`、`sortUpdated`、`sortTitle`、`sortLinks`、`statsLoading`、`filteredOfLoaded`、`metaPending`、`metaFailed`、`metaRetry`、`emptySearchTitle`、`selectionBarLabel`、`selectedCount`、`clearSelection`、`deselectForFusion`。
- en/zh 插入既有 `shelf` 对象（既有 19 键零改动）；zh-TW/ja/ko/ru 的 `paradigms` 段原本只有 `moduleLabel/canvas/fusion`（**既有缺口**：`shelf`/`space` 等段在这四个语种本就缺失，页面既有文案在这些语种回退显示 key 名），本次为四语种新建仅含上述 17 个新键的 `shelf` 对象——新增文本六语齐全，未越权回填既有缺口。
- 已用脚本校验：六语新键集合完全同构，en/zh 旧键全集保留。
- 未新增 `zh ? ... : ...` 三元、无硬编码中英文可见文本。

## 测试清单（src/__tests__/paradigms/paradigm-list-uiux.test.tsx，新建）

页面级（真实 `ParadigmShelfCard`/`SearchInput`/`SelectionActionBar`/`ParadigmOriginFilter`，仅 mock `next/navigation`、`@/lib/api` 三个 paradigms 方法、`sonner`、`useParadigmPeek` 触发缝）：

1. `#1` 基础卡先渲染 + 并发上限 ≤4（maxInFlight 实测）+ 逐路放行渐进补齐；
2. `#1` 单卡两路皆败：其它卡不受影响、失败卡基础信息保留、全页无 `v0`/`⇄ 0 linked`、统计区诚实计数、局部重试仅重拉失败卡并合回；
3. `#4` 300ms 防抖（窗口内仍全量）、标题/摘要大小写不敏感命中、筛选计数口径、与 origin 服务端过滤叠加、可访问清除；
4. `#5` `?sort=title` 深链恢复不改写 URL；`sort=bogus` 与显式 `sort=updated` 幂等清理（replace + `scroll:false`、保留 `view=grid`、清理后不再重复写）；切换写 `?sort=links`、导航后恢复、切回默认清参；
5. `#5` 纯函数：updated 降序同值稳定、title locale 比较同值稳定、links 已知降序（含真实 0）/未知保序垫底、`parseShelfSortParam` 四态、`filterShelfItemsByQuery` 大小写与空串；
6. `#3` peek 契约保持、`aria-pressed`、真实计数、不足两项 disabled、融合 href 精确断言（`?ids=pa%2Cpb&from=%2Fparadigms`）且无错误 toast、清除、筛选剪枝后操作条隐藏；
7. `#6` loading/部分水合/完成三态统计占位、error 重试恢复、empty 诚实 `0 paradigms`、无控制台错误（过滤 RTL act 噪音）。

## 写域自检

- `git status` 变更集：list-page.tsx、model.ts、六个 messages/*.json、docs/backend-requests.md（append）、新建测试文件——均在白名单；另有任务自带的 prompt 文件（白名单允许保留）。
- `map-with-concurrency.ts`、API client/types、`SearchInput`、`SelectionActionBar`、卡件、space/detail/draft/fuse 页面、全局 CSS、配置、路由文件：零改动。
- 无 `Promise.all(response.paradigms.map(hydrateShelfItem))` 形式的全量阻塞（model.ts 保留的 `hydrateShelfItem` 是 space-page 既有消费者所需的 per-item helper，未改动；新增代码仅 per-item `allSettled` + `mapWithConcurrency` 有界并发）。
- 无新增 `sm/md/lg` 断点、窄屏 hook、drawer、移动操作条、load more。
- 无 Git 写操作（未 commit/push）；未启动服务/端口/浏览器；未发网络请求。

## 未执行验证的如实声明

按边界要求，本人**未运行** Vitest、lint、typecheck、build 或任何 dev server；以上测试为静态编写，正确性依据源码契约静态推演（已二次通读测试与实现），实际绿/红待 Codex 执行验收。已知需验收留意的点：

- `useSearchParams` 未包 Suspense：与既有 draft/fusion 页（同为裸 re-export 路由）一致的先例，但 market 页是包 Suspense 的另一惯例；若 build 对静态预渲染报错，需在路由层补 Suspense（路由文件不在本批白名单，未动）。
- 测试 mock 的 `useSearchParams` 做了引用缓存以模拟 Next 的引用稳定语义；`useRouter` 每次渲染返回新对象，会使清参 effect 在 mock 环境下随重渲染重复触发（断言只校验目标 URL 与收敛后不再调用，生产环境 router 引用稳定，无此问题——与 market 测试同款模式）。
- 控制台错误断言过滤了 `not wrapped in act` 噪音；若 React Query v5 在查询失败时另有 console.error 行为，`#6` 首条用例可能需按实际调整。

## 风险与回滚

- 风险（低）：`ParadigmShelfItem`（space-page 共用类型）未改动，列表页使用新类型 `ParadigmShelfListItem`，两页解耦；`hydrateShelfItem`/`safeMarkdownFileName` 导出原样保留，space/detail/peek 消费者不受影响。
- 风险（低）：渐进水合下 `links` 排序会随元数据到齐发生一次性归位（规格要求的行为）；`updated`/`title` 无此现象。
- 风险（低）：`ja/ko/ru/zh-TW` 既有 `shelf` 段缺口仍在（状态 quo），本批新增文本不受影响。
- 回滚：`git checkout -- src/modules/paradigms/pages/list-page.tsx src/modules/paradigms/model.ts messages/ docs/backend-requests.md` 并删除新测试文件即可整体还原；model.ts 新增部分为纯增量，单独回滚 list-page.tsx 亦可（旧页面不消费新导出）。

## 违反边界的实际行为

无。未执行任何被禁命令（仅只读 shell 检查：grep/sed/cat/git status/python 读校验），未运行测试/构建/服务，未做 Git 写，未触碰 `main` 或 `:3000`，未启动子 agent，未修改白名单外文件。

## 验收修正（20260723，prompt-103）

- Codex 独立验收运行定向 Vitest（本测试文件 + `paradigm-space-filters` + `hf/selection-action-bar` + `hf/search-input`）：39 个测试 38 通过，唯一失败为本文件 `#4` 用例 line 327 `expect(screen.getByText('Alpha patterns')).toBeTruthy()`。
- 根因（DOM 证据确认，非产品逻辑错误）：点击 `System` 后 React Query 对新 queryKey 进入 loading，旧卡清空使 `waitFor(Beta 消失)` 过早成功，随后的同步 Alpha 断言发生在新筛选响应落地之前。
- 修正内容（仅 `paradigm-list-uiux.test.tsx` 一处）：保留「Beta 消失」检查，将 Alpha 断言改为 `expect(await screen.findByText('Alpha patterns')).toBeTruthy()`，等待新筛选响应实际渲染到 DOM；随后再断言 `mocks.list` 最后一次调用含 `{ origin: 'system' }`。未降低覆盖：仍验证 origin 服务端过滤与已稳定客户端搜索的叠加，未使用任意延时、测试跳过或 mock 伪造。
- 如实声明：K3 本次仍未运行任何命令（无 npm/Vitest/lint/typecheck/build/Git/服务/网络）；缺陷由 Codex 的定向 Vitest 发现并报告，本次仅依据失败证据修正等待条件，实际复跑结果待 Codex 验收。
