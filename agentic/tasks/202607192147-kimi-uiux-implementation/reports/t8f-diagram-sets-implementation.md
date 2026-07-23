# T8-F / P13：/diagram-sets 列表体验精修 — 实现报告

## 写域（严格限白名单）

| 文件 | 变更 |
| --- | --- |
| `src/modules/diagram-sets/pages/list-page.tsx` | 分页累积、视图切换、圈选横幅/ESC/SelectionActionBar、ErrorState description、--topbar-h、Space total 透传 |
| `src/modules/diagram-sets/pages/_components/DiagramMasonryGrid.tsx` | 新增导出 `DiagramListView`（a11y 列表视图）；瀑布流零改动 |
| `src/modules/diagram-sets/pages/_components/SpaceDiagramSection.tsx` | 新增可选 `total` prop 与本地化「还有 N 项」说明 |
| `src/modules/diagram-sets/pages/_components/use-diagram-sets-query.ts` | 未改动（筛选状态原样满足需求，分页状态属页面层，无需侵入） |
| `messages/{en,zh,zh-TW,ja,ko,ru}.json` | `diagrams.*` 新增 11 个 key，六语严格同构、同字母序 |
| `src/__tests__/diagram-sets/diagram-sets-list-uiux.test.tsx` | 新建，8 例 |
| 本报告 | 新建 |

未触碰：`useDiagramSets` 共享 hook、API 层、抽屉、认证、路由、其它页面、全局 CSS、`DiagramSetsToolbar`/`FilterRail` 等共享件。

## 逐项映射

1. **选择模式**：圈选开启后渲染可见的 `role="status" aria-live="polite"` 本地化横幅（`diagrams.selectionModeHint`：点击选择/再次点击取消/ESC 退出，文案与 /codesets 同契约）；ESC 全局监听退出并清空（仅圈选模式挂载时注册）；手写 fixed 浮条删除，改消费共享 `SelectionActionBar`（`count/label/clearLabel/formatCount/primaryAction/onClear`），外层 `pb-[max(1.25rem,env(safe-area-inset-bottom))]` safe-area 处理 + 主区 `pb-28` 防遮内容；清除按钮只清空选择、不退出模式；`buildDraftHref(assets, '/diagram-sets')` 提取范式逻辑原样保留。
2. **错误态**：沿用 `ErrorState` 并补 `description={t('diagrams.loadErrorDescription')}`，title/description/error/retry 结构化齐全，无手写按钮；重试走 `reload`（回第 1 页 + `refetch`）。
3. **视图切换**：工具栏 `headerAction` 内新增 `role="group"` 双按钮（`diagrams.viewMasonry`/`diagrams.viewList`，各带 `aria-pressed`），瀑布流仍为默认。新 `DiagramListView`：`role="list"`（`aria-label=diagrams.listLabel`）/ `role="listitem"`、单列且 DOM 序=视觉序；卡片为原生 `<button>`（可聚焦，`focus-visible` 环），`onKeyDown` 对 Enter/Space `preventDefault()` 后调同一 `onOpen` 打开既有抽屉（避免原生激活二次触发）；只展示引擎点/名称/描述/来源轻量行，复用 `diagram-sets-model` 的 `engineDot/engineLabel/sourceLabel`，不复制瀑布流的缩略图/渲染/reindex 业务卡片逻辑；`DiagramMasonry` 及其调用未删未改。
4. **加载更多**：页面层 `pagination={key,page,earlier}` 状态，hook 调用从硬编码 `pageSize:200` 增补 `page`；「加载更多」（`diagrams.loadMore`）点击时先把当前页并入 `earlier` 快照再 `page+1` —— 累积而非覆盖；`filterKey=q|engine|sourceKind|tags` 变化时以 React 渲染期同步重置模式回第 1 页并丢弃 `earlier`（避免旧累积页与新筛选短暂混排）；工具栏 `countText` 与按钮旁均显示 `已加载 / 总量`，`allItems.length >= total` 时按钮消失。共享 hook/API 未改。
5. **Space 聚合**：`api.space.listMyFiles` 返回 `SpaceMyFilesResult{items,total,page,page_size}`（`src/lib/api/types/space.ts:32`），total 与 items 同请求同 kinds 过滤，可可靠得出剩余量 —— 非伪造。`SpaceDiagramSection` 新增可选 `total`，`total > files.length` 时显示 `diagrams.spaceMore`（「还有 N 项」+ 打开任一文件进入对应 codeset Space 的说明）；各文件卡的 `onOpen → /codesets/{project_id}/space` 现有安全入口原样保留并补了测试断言。
6. **高度**：外层 `h-[calc(100vh-3.5rem)]` → `h-[calc(100vh_-_var(--topbar-h))]`；FilterRail `lg:top-0 lg:max-h-[calc(100vh-7rem)]` → `lg:top-[var(--topbar-h)] lg:max-h-[calc(100vh_-_var(--topbar-h))]`；主区同改。3.5rem/7rem 魔数全删。移动端布局类未动（自然滚动、`colsFor` <520px 单列保留）。
7. **reindex（事实阻塞，未改逻辑）**：已核查证据 —— `reindexDiagramSet` 仅返回 `{job_id,status}`（202 已入队，`api-types.gen.ts:4950`）；`/jobs/{id}` 存在但 `JobResponse` 是 codeset 分析作业模型（含 `project_id`/`language`/`job_type`，`api-types.gen.ts:4331`），全仓库无任何调用把 reindex 的 job_id 喂给 `jobsApi.get`，status 为无文档化终态枚举的自由字符串。**证据不足以状态驱动，按禁令保留 1500ms `setTimeout(reload,1500)` 并在代码注释中记录阻塞原因。** 需要后端确认 reindex job 是否入同一 jobs 表、终态值集合，方可改轮询。
8. **专属测试**：`src/__tests__/diagram-sets/diagram-sets-list-uiux.test.tsx` 8 例 —— ①切换 `aria-pressed` 与 list/listitem 语义、DOM=视觉顺序；②列表卡聚焦 + Enter/Space 开抽屉；③横幅 aria-live + 勾选出 SelectionActionBar + 清除 + 提取跳转 + ESC 退出；④200/250 分页、加载更多后 250 条且第 201 条（diagram-200）真实可达、按钮消失、q 变化重置回第 1 页且累积丢弃；⑤ErrorState role=alert 三段文案 + 重试触发 refetch；⑥外层 class 含 `var(--topbar-h)`、全树无 `7rem`、无 `3.5rem`；⑦Space total=5/已载 2 → 显示 `spaceMore {count:3}` 且点击文件 push `/codesets/p-0/space`；⑧total 不超已载时不显示剩余说明。

## 六语新增 key（`diagrams.*`，11 个）

`extractParadigm, listLabel, loadErrorDescription, loadMore, selectedCount, selectionBarLabel, selectionModeHint, spaceMore, viewList, viewMasonry, viewToggle`。en/zh/zh-TW/ja/ko/ru 六文件同一位置（块内字母序）、同 key 集；zh-TW/ja/ko/ru 该块存量值为英文（既有现状，未越权翻译存量 key），新 key 均给出对应语言文案。`cards.common.clearSelection` 六语已存在，直接复用。

## 未运行的命令（按禁令一律未执行）

- 未运行 `npm test` / `vitest` / `tsc` / `eslint` / `next build` / 任何构建与测试；上述测试与类型正确性**未经实机验证**。
- 未运行 Git、Docker、网络、浏览器、服务/端口、子代理；未安装任何依赖。
- 探索阶段为阅读代码使用了只读 shell 命令（`ls`/`grep`/`python3` 打印 JSON 结构），未做任何写操作；实现阶段全部经由文件读写工具完成。

## 真实边界与风险

- **reindex 状态驱动阻塞**：见第 7 项；需后端契约确认后再改。
- **`--topbar-h` 为 4rem，旧魔数 3.5rem**：token 化后外层容器高度比原来少 0.5rem —— 这是按 token 定案的正确收敛（旧值本就与 `TopNavbar h-16` 不符），但视觉上会有 8px 差异。
- **分页快照语义**：`earlier` 是点击时刻的页快照；抽屉变更/删除/重试统一走 `reload` 回第 1 页重取。若用户在第 2 页时后台数据变化，旧快照可能短暂滞留 —— 与「加载更多」类累积列表的常规取舍一致。
- **筛选期瞬态**：hook 在筛选变化后、新数据返回前不清空 `items`（共享 hook 既有行为），列表短暂显示旧筛选结果，与本批无关、未越权修改。
- **`paradigms.actions.*` 在 zh-TW/ja/ko/ru 缺失**（既有问题，圈选按钮文案在这四种语言下回退为 key 原文）：属白名单外既有 key 的补齐，未代庖，仅在此报告。
- **`detail` 查找由 `items` 改为 `allItems`**：修复了「在第 2 页打开第 1 页卡片时抽屉取不到数据」的潜在问题，行为变化属本批预期。
- 新测试为 jsdom 集成式（真实 `DiagramListView`/`SpaceDiagramSection`/工具栏/筛选 hook + 桩掉的瀑布流/抽屉/FilterRail/GraphRenderer），未运行，首次执行时可能有个别断言需按实际 DOM 微调（如可访问名匹配）。

## Lint 根治补记（2026-07-23 返修）

- **警告**：`list-page.tsx:66` react-hooks —— `earlierItems` 条件表达式中的字面量 `[]` 每次渲染新建引用，导致 `allItems` useMemo（line 82）依赖每渲染都变化。
- **修法**：模块级常量 `EMPTY_ROWS: DiagramSetRow[] = []`，key 失配帧回退 `EMPTY_ROWS` 替代字面量 `[]`，依赖引用稳定。未加 disable 注释、未删 useMemo、未改任何产品行为（筛选同步重置、累计分页、detail 从 allItems 查找语义原样）。
- 按禁令未运行 lint/测试/构建，修复为静态语义等价改写。

## 既有功能保持

瀑布流（`DiagramMasonry` 零改动、仍默认）、抽屉打开/关闭与 `onChanged/onDeleted`、`buildDraftHref` 参数与 handoff 报错路径、Space 文件跳 `/codesets/{id}/space`、`scope:'mine'`、筛选/排序/facet 语义、移动端自然滚动与单列阈值均未变。
