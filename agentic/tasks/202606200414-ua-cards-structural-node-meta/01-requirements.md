# 01 需求分析

## 任务 ID
`202606200414-ua-cards-structural-node-meta`

## 背景
UA Cards parity 细粒度切片 α：结构节点 `languageNotes` + `tags`。R3 Native CodeGraph（已于分支 `feat/ua-cards-structural-node-meta` base `6a3e74d5` 合入）的合同已在 `CardsUaGraphNode` 层携带 `tags: string[]`（必填）和 `languageNotes?: string`（可选），但当前 `cardsUaCodeAdapter` 没有把这两个字段透传到结构模型，面板也没有渲染。

## 目标
将 `tags` 与 `languageNotes` 从 native CodeGraph node 一路透传到结构节点（symbol）信息面板：

1. `cardsUaCodeAdapter.ts`：`symbolFeature` 把 `tags` / `languageNotes` 写入 synthetic GeoJSON feature properties。
2. `cardsModel.ts`：`CardsSymbol` 增加 `tags?: string[]` / `languageNotes?: string` 可选字段；`parseGeoJSON` 从 symbol feature properties 读取并填充。
3. `locales.ts`：`panel` 区块新增 `languageNotes` / `tags` 两个 locale key，中英文各补全。
4. `CardsSelectionInfoPanel.tsx`：symbol 选中分支新增 `languageNotes` 可折叠区块 + `tags` chip 行；两者均为条件渲染（字段缺失时不渲染）。
5. `cards.module.css`：新增 `.languageNotesSection` / `.languageNotesToggle` / `.languageNotesToggleHint` / `.languageNotesContent` / `.symbolTagList` 等样式类。

## 非目标
- 不新增 API 接口或后端逻辑变更。
- 不变更 GeoJSON 文件路径（GeoJSON path 无此数据，条件不渲染 = 正常行为）。
- 不新增 building/district feature 的 tags/languageNotes 透传（当前 file/package 面板不展示此信息，按需再做）。
- 不涉及 domain graph 或 knowledge graph adapter。

## 用户故事
> 作为开发者，在结构图中点击一个 symbol 节点后，我希望在右侧信息面板看到该节点的「概念说明」（LLM 生成的语言概念注释）可以折叠展开，以及「标签」chip 行，方便理解当前符号的语言特性和分类。

## 输入
- UA native CodeGraph JSON（含 `tags` / `languageNotes` 字段的 node）

## 输出
- `CardsSymbol` 携带 `tags` / `languageNotes`
- 面板：条件渲染可折叠 languageNotes + tags chips

## 验收标准
1. `adaptCardsUaCodeGraph` 处理带 `tags`/`languageNotes` 的 UA node 时，输出的 `CardsSymbol` 携带对应字段。
2. `tags=[]` 且无 `languageNotes` 时，`CardsSymbol.tags` 和 `.languageNotes` 均为 `undefined`。
3. 面板渲染带 `languageNotes` 的 symbol 时，显示可折叠区块；未展开时内容隐藏，展开后显示文本。
4. 面板渲染带 `tags` 的 symbol 时，显示 chip 行；symbol 无 `tags` 时不渲染该区块。
5. `npm test` 目标测试文件全绿；`npm run build` 通过（仅既有 ESLint warning）。
