# T8-I / P19：Paradigms 列表桌面端实施（Kimi K3）

你是受 Codex 监督的前端实施者。当前用户已明确：**后续不做移动端，所有工作仅面向桌面端，禁止新增任何移动端/窄屏专属布局、抽屉、断点状态、加载更多或触摸交互。**

## 0. 绝对边界

- 唯一 worktree：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-a-t8i-paradigms-list`
- 唯一分支：`feat/202607192147-kimi-uiux-lane-a-t8i-paradigms-list`
- 基线提交：`c48a1fce9b4e750d29762802be2afde692c81835`
- 模型：K3。
- 禁止 Git 写、npm、Vitest、lint、typecheck、build、Playwright、Docker、服务、端口、部署、网络请求、浏览器、子 agent；不得触碰 `main` 或 `:3000`。
- 可以静态阅读源码、用编辑工具写白名单文件。不要用 shell 写文件；不要擅自执行任何命令。完成后停下并报告，等待 Codex 验收。

## 1. 只读范围

- `src/modules/paradigms/pages/list-page.tsx`
- `src/modules/paradigms/model.ts`
- `src/modules/paradigms/map-with-concurrency.ts`（既有 canonical helper，只读、不得修改）
- `src/modules/paradigms/fusion-navigation.ts`（只读）
- `src/components/paradigms/{ParadigmShelfCard,ParadigmOriginFilter,ParadigmGlyph,ParadigmKindBadge,ParadigmOriginBadge,paradigm-ui}.tsx`
- `src/components/hf/{SearchInput,SelectionActionBar,AssetGrid,CardSkeleton,EmptyState}.tsx`
- `src/components/ui/{button,select,tooltip}.tsx`
- `src/lib/api/domains/paradigms.ts`、`src/lib/api/types/paradigms.ts`、相关生成类型（只读）
- `src/lib/i18n.tsx`、`src/lib/utils.ts`
- `src/__tests__/paradigms/**`、`src/__tests__/hf/{search-input,selection-action-bar}.test.tsx`
- `messages/{en,zh,zh-TW,ja,ko,ru}.json` 的 `paradigms` 段
- `docs/backend-requests.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/{06-kimi-implementation-plan.md,commands.md}` 的 T8-I/P19/B4 相关段

不得阅读或修改其它目录/页面来扩大范围。

## 2. 唯一写入白名单

- `src/modules/paradigms/pages/list-page.tsx`
- `src/modules/paradigms/model.ts`
- `messages/{en,zh,zh-TW,ja,ko,ru}.json`（仅 `paradigms.*` 新增/调整 key，六语严格同构）
- `docs/backend-requests.md`（仅追加 B4：Paradigms 服务端 `q` + 分页需求；不改既有条目）
- `src/__tests__/paradigms/paradigm-list-uiux.test.tsx`（新建或若已有则扩展）
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-102-t8i-paradigms-list-desktop.md`（本 prompt 可保留）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8i-paradigms-list-implementation.md`（新建，华文）

白名单外零改动。尤其禁止修改 `map-with-concurrency.ts`、API client/types、SearchInput、SelectionActionBar、卡件、space/detail/draft/fuse 页面、全局 CSS、配置和路由文件。

## 3. 已确认源码/API事实（不得虚构）

1. `api.paradigms.list(filters)` 仅接受 `target_kind?` 与 `origin?`；后端没有 `q`、`page`、`page_size`，不得假装传这些字段或修改 API client。
2. 现有 `list-page.tsx` 在 queryFn 内 `Promise.all(response.paradigms.map(hydrateShelfItem))`，每个范式追加 `listVersions` + `listLinks`，形成无界 N+1；现有 `hydrateShelfItem` 一次并行拉版本/绑定。
3. `mapWithConcurrency` 已是 T4-A 的 canonical helper：默认/可传有界并发、输入顺序稳定、单项失败返回 `rejected`；只能消费，不可修改。不得再造并发 helper，也不得仍使用对全量范式的 `Promise.all` / `Promise.allSettled`。
4. `SearchInput`、`SelectionActionBar` 已有 canonical 契约，必须复用。`SelectionActionBar` 不作 fixed/sticky 决策；本页放在桌面筛选/卡片区的正常文档流，避免遮挡内容。
5. 当前 fusion 选择通过 `buildFusionHref(selectedIds, '/paradigms')` 与既有 error toast；该语义必须完整保持。至少两项才可融合；退出选择模式、清除、过滤条件改变、搜索结果不再可见时均不得留下隐藏选择。
6. `ParadigmShelfCard`、`ParadigmOriginFilter` 与 `ParadigmPeekDrawer` 是既有产品契约，非选择模式必须仍能打开既有 peek；选择模式必须仍有准确的 `aria-label` / `aria-pressed` 语义。
7. 计划 T8-I / P19 必做六项：
   - #1 消除列表 N+1 对用户可见阻塞：保留列表响应后即显示基础卡；每个卡的版本/绑定元数据以**有界并发、渐进水合**补入，单卡水合失败不使整页失败，显示诚实的局部未知状态；排序必须在未水合/水合完成的状态下稳定且不乱跳。
   - #2 压缩页头，不重做基础设计语言；标题、描述、固定高度统计区和工具区层级清楚。
   - #3 选择模式复用 `SelectionActionBar`，有真实计数、清除、融合主操作和键盘/ARIA语义；原有融合导航/错误保持。
   - #4 客户端标题/摘要搜索，300ms debounce；使用 `SearchInput`，不调用不存在后端 `q`；清除可访问名本地化；只基于稳定 debounce 值筛选。
   - #5 排序原生 `Select` + `?sort=` URL 深链；至少 `updated`（默认）、`title`、`links` 三种。无效或显式默认 `sort` 必须幂等清理；无关 query 保留；切换/浏览器前进后退可恢复。links 排序在元数据尚未到齐时必须确定且稳定（已知 linkCount 优先，未知保持稳定原顺序）。
   - #6 统计行在 loading/error/empty/部分水合/完成时保持固定或最小稳定高度，不能因数字/内容跳动；统计必须诚实区分列表 `total` 与客户端筛选结果，不能把未拉取或水合失败伪装成零。
8. B4 只登记不阻塞：在 `docs/backend-requests.md` 追加前端 v1 的客户端筛选限制，并请求 `GET /paradigms` 的可选 `q`、`page`、`page_size`（明确 total/排序/兼容语义）。

## 4. 桌面实施要求

- URL 唯一真源仅用于 `sort`；现有 type/origin 筛选保留其本地状态，不发明 URL 参数。写 URL 统一 `router.replace(..., { scroll:false })`，默认 updated 不落 URL；保留无关 params。
- 基础卡在 `api.paradigms.list` 成功后立即渲染。模型层可提供不含元数据的安全初始 `ParadigmShelfItem`，并以批次/回调渐进写入；不能让一个元数据请求失败清空已成功的范式列表，也不能把缺失值显示成 `0` 或 `v0`。
- 控制元数据水合并发为明确小常量（推荐 4），生命周期取消/旧请求竞争安全：筛选变化、查询刷新、组件卸载后，旧水合结果不得覆盖新列表。
- 搜索匹配 `title` 与 `summary`，大小写/locale 安全的普通字符串包含语义即可；搜索、targetKind、origin、sort 任一改变时，选择集合只保留当前可见 id，若没有选择则退出/隐藏操作条。
- `links` 排序必须使用真正已取得的 `linkCount`，未知元数据不能捏造 `0`；`updated` 继续按 `updated_at` 降序，`title` 按 locale-aware 比较且同值回退到稳定输入序。
- 所有新增用户可见文本必须六语 i18n；禁止新增 `zh ? ... : ...` 和硬编码英文/中文可见文本。不得删除已有语种键或重排无关键。
- 不做移动端：不要新增 `sm/md/lg` 断点分叉、窄屏 hook、drawer、手机操作条、移动 load more；既有响应式 class 仅在必要的桌面布局保持下原样保留。

## 5. 测试（必须写、但不得自行运行）

新建/扩展 `src/__tests__/paradigms/paradigm-list-uiux.test.tsx`，至少覆盖：

1. 列表响应到达时基础卡先出现，元数据请求受并发上限控制且逐步补齐；
2. 单个版本/绑定水合失败不伤害其它卡、不伪造 0/v0，重试/刷新路径诚实；
3. 300ms 防抖标题/摘要搜索、可访问清除、与 type/origin 联合过滤；
4. `?sort=title/links` 恢复、无效/默认 sort 清理、翻页外无关 query 保留；
5. 三种排序稳定性（尤其 links 元数据未知/已知混合）；
6. SelectionActionBar 计数、aria、清除、筛选后不可见选择移除、融合路径与不足两项 disabled；
7. loading/error/empty/partial hydrate 的稳定统计区与无控制台错误。

Mock 必须符合真实 `api.paradigms.*` 契约；不要把真实组件替换成绕过产品逻辑的大型 mock。

## 6. 报告与完成条件

报告必须逐条对应 P19 #1—#6 与 B4，列出：真实 API 事实、渐进水合与失败处理、URL 语义、选择/可访问性、六语 key、测试清单、风险/回滚、写域自检、未执行测试的如实声明，以及任何违反边界的实际行为。

完成前静态自检：无 `Promise.all(response.paradigms.map(hydrateShelfItem))` 形式的全量阻塞；不新增移动端专属逻辑；无 API client 改动；六语 key 集同构；写入严格在白名单。不要 commit、push、部署或继续 T8-J。
