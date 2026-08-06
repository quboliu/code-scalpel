# Claude 审核：符号节点显示单调性与分层渲染方案

审核者视角：地图渲染 / MapLibre GL JS 原生 placement 机制 / 交互图谱架构。
审核基于实际代码阅读，非纯理论：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_symbol_layout.go`

---

## 1. 总体判断：部分同意

**方向正确，根因成立，核心抽象（节点本体脱离 collision、名称标签保留 collision）是对的根治路线。**

但方案有一个**承重缺口被当成了可选项**：`revealZoom`（按符号重要度 + 互相间距渐进显现）在你的 proposed design 里被写成"是否应该一并纳入"，实际上它**不是可选项，是这次改造能不能用的前提**。

原因一句话：一旦 `symbol-core` 开 `allow-overlap`，你就**主动放弃了 collision 做密度治理这件事**。collision 以前在密集文件里帮你"删掉一部分符号"——现在你要它不删（这正是用户要的"出现后别消失"），那密集文件里所有徽章会在同一个 zoom 一起冒出来、永久糊成一团。你不是消灭了问题，是把"随机消失"换成了"永久重叠成饼"。要让"本体单调存在"且"密集文件可读"同时成立，**唯一出路是用确定性的分级显现（revealZoom）替代 collision 来管密度**。

所以结论是：**主体方案可做、应做，但必须和 spacing-aware 的 `revealZoom` 捆绑实施，不能先拆层、把 revealZoom 留作 follow-up。** 拆层但不补 revealZoom = 把 bug 从"消失"变成"糊饼"，仍然不达标。

---

## 2. 根因分析是否成立：成立，并补一条更硬的机制证据

你列的五条根因我逐条核对，全部成立。补充一条你没点明、但是当前"本体被挤掉"最直接的机制：

**MapLibre 全 style 共享一个 CollisionIndex（`crossSourceCollisions` 默认 `true`）。** 也就是说 `symbol` 层的徽章碰撞盒，和 `building-label` 的 chip/文字碰撞盒、`district-label`、各类 `road-*-arrow` 的 `→` 文字碰撞盒，**全部丢进同一个碰撞索引里按 `symbol-sort-key` 排队抢位**。这解释了你担心的两件事：

1. 文件标签 `building-label`（`icon-allow-overlap:false` + `text-allow-overlap:false`，style.ts:594/600）确实**能挤掉符号徽章**——它们在同一个池子里竞争，而 `building-label` 的 `areaTier` 排序权重和符号的 degree 权重不在一个量纲上，谁赢不可控。
2. `district-label` 你已经用 `maxzoom: zSym`（style.ts:666）让它在符号 LOD 后退场，这条修对了，但只解决了 district 一家，`building-label` 和符号自身互碰仍在。

至于"单调性"本身——这是 MapLibre 的**固有性质，不是 bug**：placement 在屏幕空间逐帧重算，徽章 `icon-size` 随 zoom 从 0.8 插值到 2.4（`glyphSize(zSym,0.8,2.4)`，style.ts:623），碰撞盒在长大；同时世界在屏幕上摊开（盒子互相拉远）。这两股力此消彼长，placement 结果**没有任何"zoom 越大已显集合越大"的保证**。filter 单调 ≠ 渲染单调。根因 #2 完全成立。

**一句话核对结论：根因成立，且当前 `symbol` 层 `icon-allow-overlap:false`（style.ts:632 区域）使本体直接参与这套不单调的 placement，是症状的直接来源。**

---

## 3. proposed design 是否足够彻底

**抽象层面彻底，密度治理层面不彻底。**

- ✅ 彻底的部分：把"本体"从"名称"拆开、让本体 `allow-overlap:true + ignore-placement:true` 脱离 collision——这是对的，而且**你仓库里已经有这个模式在跑了**：`symbol-focus-icon`（style.ts:744–757）正是 `icon-allow-overlap:true` + `icon-ignore-placement:true` + 同一个 `kindIconImage()`，它给"选中 + 邻居"徽章做了"基底被压暗/碰撞剔除也始终亮"的保证。`symbol-core` 本质就是**把 `symbol-focus-icon` 从"只对选中"推广到"对所有符号、按 zoom 渐显"**。这等于方案已经有一份 in-repo 的可行性证据，风险很低。

- ❌ 不彻底的部分：密度。`allow-overlap` 之后，决定"看不看得清"的唯一旋钮就是"哪些符号在当前 zoom 该出现"。而你现在的 `minSymbolZoom` **只由 `boundaryClearance`（符号锚点到文件边界的距离）算**（map_geojson.go:1246 `region.DistanceToBoundary(anchor)` → 1253 `symbolMinZoomForBoundaryClearance`）。它保证的是"符号的安全圈落进文件内才显"，**完全不含"符号之间互相多近"**。后果：靠近文件中心的一批高 degree 符号，clearance 都大、`minSymbolZoom` 都小，会在同一个 zoom 一起冒出来——`allow-overlap` 之后它们就直接叠在一起。

  好消息是补这条**工程上很便宜**：布局阶段本来就算了最近邻间距（`nearestDistance2`、`spacing`，map_symbol_layout.go:197/228），revealZoom 直接复用——"该符号到最近已放置符号的世界距离，换算到屏幕上 ≥ 徽章直径 + padding 的那个 zoom"，就是它的 revealZoom。单调（zoom 越大越多符号满足）、确定（无随机）、可解释（密的地方晚点显，疏的地方早显）。

---

## 4. 潜在副作用与遗漏场景

1. **密度变饼（最大副作用，已在 §3 讲）。** 不补 spacing-aware revealZoom 必然出现。
2. **交互层迁移漏点（高危）。** 当前 6 处把交互锚在 `'symbol'` 层，全部要改到 `symbol-core`，漏一处就出"点不到/点错层"：
   - MapLibreView.tsx:538 `for (const layer of ['symbol','building-fill','district-fill'])`（hover/probe 主循环）
   - :833 contextmenu 的 `queryRenderedFeatures(box,{layers:['symbol']})`
   - :879 `map.on('click','symbol', …)`
   - :885 building-fill 点击里 `queryRenderedFeatures(…{layers:['symbol']})` 的"点到符号就不弹楼"护栏
   - :895 district-fill 点击里 `{layers:['symbol','building-fill']}` 护栏
   - :929 空白点击 `{layers:['symbol','building-fill','district-fill']}` 的 clearAll 判定

   **铁律：`symbol-label` 永远不许出现在任何 `queryRenderedFeatures` 的 layers 列表里**，否则就会出现"点到的是会碰撞消失的文字、不是稳定本体"的错觉（你担心的第 5 条，确有此坑）。
3. **`ignore-placement:true` 的跨层影响（你担心的第 3 条）——方向是好的，不是坏的。** `ignore-placement:true` 意味着 `symbol-core` **不把自己的盒子加进碰撞索引**，即它不挡 `building-label`、不挡 `symbol-label`。配合 `allow-overlap:true`（自己也不被别人挡），结果是本体与 collision **完全解耦**：既不被挤、也不挤别人。这正是想要的语义。唯一代价是视觉上徽章可能压住 `building-label` 文字——靠 z-order（symbol-core 画在 building-label 之上）+ 徽章白 halo + revealZoom 控密度解决，不是 bug。
4. **`building-label` 反向影响消失。** 一旦本体不进碰撞池，`building-label` 再也挤不掉本体（§2 的机制对本体失效）。所以"文件标签导致符号消失"这条会**自动随拆层消除**，不需要专门去弱化 `building-label`（弱化它可作可选的视觉优化，但不是修复必需）。
5. **zoom 过渡的淡入闪烁（残留、可接受）。** `allow-overlap` 的符号在首次进入仍有 ~300ms 的 fade-in，但**一旦 placed 且持续满足 filter 就不会 fade-out**——不会出现"闪一下消失"。这不是单调性破坏，最多是观感，必要时调 `fadeDuration`。
6. **选中态已天然安全。** 选中/邻居走 `symbol-focus-icon`（allow-overlap），本就脱离 collision，本次拆层不影响、也不需要再造 overlay（你担心的第 12 条已被现状覆盖）。

---

## 5. 更推荐的实现方案

**我不同意把"circle 画本体"作为首选，推荐用单一 symbol-icon 层做 `symbol-core`。** 理由是工程对等 + 复用既有资产，circle 只作防御性备选。

### 推荐：`symbol-core` = symbol 层（icon-only，复用现有徽章 sprite）

```ts
{
  id: 'symbol-core',
  type: 'symbol',
  source: SOURCE_ID,
  filter: ['all', ['==', ['get','kind'], 'symbol'], symbolRevealFilter()],
  minzoom: zSym,
  layout: {
    'icon-image': kindIconImage(),          // 复用现有 F/M/C/S/I/E/T/K/V 徽章
    'icon-size': glyphSize(zSym, 0.8, 2.4),
    'icon-anchor': 'center',
    'icon-allow-overlap': true,             // 关键：不被挤
    'icon-ignore-placement': true,          // 关键：不挡别人、不进碰撞池
    // 注意：绝不放 text-field —— 一旦有文字，本体又被绑回 collision 生命周期
    'symbol-sort-key': currentPrioritySortKey,
  },
}
```

为什么不用 circle：

- **circle 不能直接画类型字母**，要本体 + glyph 两层；而你的徽章本来就是"圆圈+字母+配色"一体的预渲 sprite（`SYM_ICON_NAMES`，addImage 注册）。用 circle 等于**主动丢掉这套已经做好的徽章**，再用 symbol 层补字母——绕一圈回到 symbol 层，还多了一层。
- **单调性 symbol-icon 已经够。** `allow-overlap:true` + `ignore-placement:true` + 无 text-field 时，`icon-optional` 不起作用（它只在有 text 时生效），符号**没有任何剩余的 placement 隐藏路径**。`symbol-focus-icon` 在仓库里已经这么跑、就是证据。
- circle 的唯一额外保证是"层类型级别天然无 collision"（未来没人能手滑给它设 allow-overlap:false）。这是真优点，但不值得用"丢徽章 + 加 glyph 层 + 字母要走 glyphs PBF 字体服务"换。**真要这层保险，按 §备选 加一个不可见 circle 命中层即可，不必让 circle 当本体。**

### 备选（仅当徽章 sprite 出问题时）：circle 本体 + symbol-glyph 字母

`symbol-core-circle`(circle，data-driven `circle-color` 按 kind) + `symbol-core-glyph`(symbol，字母，allow-overlap)。glyph 即便被碰撞也只掉字母、不掉底圆。代价：要把 sprite 里的配色/字母重新在 circle + 文字里实现一遍。**仅作 fallback，不作首选。**

### 命中层（可选增强，对应你的 idea #4）

如需更大点击容差，加一个**不可见 circle** `symbol-core-hit`（`circle-opacity:0`、半径略大于徽章），所有 click/hover/contextmenu/queryRenderedFeatures 锚到它。好处：命中区稳定、和视觉徽章尺寸解耦。非必需，symbol-icon 本身可被 query 命中（现有 contextmenu 用 ±9px 容差框就能中）。

### 后端 `revealZoom`（必需，不是可选）

- **新增**每符号 `revealZoom`，spacing-aware：基于 `nearestDistance2`（map_symbol_layout.go:228 已算）换算"最近邻屏幕距离 ≥ 徽章直径 + padding"的 zoom。
- 前端统一显现门槛：`zoom >= max(zSym, minSymbolZoom, revealZoom)`。`minSymbolZoom`（边界安全）和 `revealZoom`（互叠安全）**职责正交、都保留**，不是二选一。
- 优先级仍走 degree → layoutRank → loc → isContainer，但建议后端把它**固化成一个显式 `visibilityRank` 整数**随 feature 下发，前端 `symbol-sort-key` 直接 `-1 * visibilityRank`，不要再在样式表达式里反推那串 `degree*100000 + …`（现状 style.ts:637–647 那段又长又难测）。这同时让"哪个先显"可单元测试。

---

## 6. 必须补充的验证用例

在你列的 7 条基础上，补 / 强化：

1. **【新增·核心】Puppeteer zoom 单调性序列（这是验收用户硬要求的那条）。**
   选一批高风险密集文件里的符号 id；对每个 id，从它首次出现的 zoom 开始，**逐档放大到最大业务 zoom**，每一档 `queryRenderedFeatures(point,{layers:['symbol-core']})` 按 `symbolId` 必须命中。**任意一档丢失即 FAIL。** 断言"已显集合单调不减"。
2. **【新增·密度】最大 zoom 密集文件可读性。** 在最密文件、最大 zoom 下，统计 `symbol-core` 徽章两两屏幕间距 < 徽章直径的比例，必须低于阈值；或断言"revealZoom 分级生效"（同一 zoom 下显现数 ≤ 该 zoom 容量）。不补 revealZoom 这条必挂——它正是 §3 缺口的看门测试。
3. **【新增·静态契约】样式断言：**
   - `symbol-core` 必须 `icon-allow-overlap===true` 且 `icon-ignore-placement===true` 且**无 `text-field`**；
   - 任何 `queryRenderedFeatures` 的 `layers` 列表**不得含 `symbol-label`**（grep + 单测双保险，防回归把交互又接回会消失的文字层）。
4. **交互锚点回归。** 点 `symbol-core` → 侧边信息框、一跳路网高亮、focus ring 全对；点 `symbol-label` 文字（如果它恰好压在徽章旁）不应触发或不应被当作命中目标。
5. **文件标签不再杀本体。** 构造 `building-label` 与符号同位的场景，断言本体在所有 zoom 始终可 query（验证 §2 机制已失效）。
6. **路网/focus 不回退。** 选中后一跳符号级 + 文件级路网高亮仍走统一 `road-bundle-highlight`（ADR 0024），**没有**新造一套 focus 线（守住 [[feedback_graph_align_to_map_only]] / 用户"不要另起 focus 线"约束）。
7. **回归：** `district-label` 在 zSym 后退场行为保持；`building-label` 行为保持产品要求。

验证必须**打真实部署**（`3002/8082` 预览，[[feedback_verify_real_not_simulate]]），不允许 build 通过就算完成。

---

## 7. 对你 8 个核心问题的直接回答

1. **方向是否正确根治？** 是。"本体不进 collision、名称进 collision"是正确抽象，且仓库里 `symbol-focus-icon` 已验证可行。
2. **symbol 层开 allow-overlap+ignore-placement 是否足够保证单调？** 是，足够。无 text-field 时 `icon-optional` 失效，本体无剩余隐藏路径。**但单调 ≠ 可读，必须配 revealZoom。**
3. **是否更应该用 circle？** 不必。symbol-icon 已足够单调且能复用徽章 sprite；circle 丢徽章、加层、字母还要走字体服务，性价比低。circle 仅作"层类型级保险"的可选命中层/fallback。
4. **circle 如何保留类型徽章？** 若坚持 circle：circle 画底圆（data-driven color）+ 独立 symbol-glyph 层画字母（allow-overlap，掉字母不掉圆）。但这是 fallback，不推荐当首选。
5. **是否同时引入后端 revealZoom？** **必须同时引入**，且要 spacing-aware（复用 `nearestDistance2`）。不是"先保留 minSymbolZoom 以后再说"——不补它，拆层只是把"消失"换成"糊饼"。
6. **如何保证交互锚定稳定本体？** 全部 click/hover/contextmenu/queryRenderedFeatures 改锚 `symbol-core`（6 处，§4 已列）；`symbol-label` 绝不进任何 query layers 列表。建议加不可见 `symbol-core-hit` circle 稳定命中区。
7. **哪些测试要改/加？** §6 全部；最关键是新增 zoom 单调性 Puppeteer 序列 + 密度可读性 + 静态契约（allow-overlap/无 text-field/query 不含 label）。
8. **有没有"看似根治实则仍被 MapLibre 影响"的漏洞？** 有一个，但不在本体——在**密度**。本体用 allow-overlap 确实根治了消失；真正残留风险是"不补 spacing-aware revealZoom → 密集文件永久重叠不可读"。这不是 MapLibre 机制坑，是方案自身的承重缺口。另一个次要点：zoom 过渡 fade-in（~300ms，不 fade-out），观感非单调性问题。

---

## 8. 最终建议：可实现，但 revealZoom 必须同切片，不允许拆成 follow-up

**结论：可直接进入实现，但有一个硬前置——`symbol-core` 拆层 与 后端 spacing-aware `revealZoom` 必须在同一个垂直切片里一起落，并且以"zoom 单调性 Puppeteer 序列 + 密度可读性"两条真实部署测试作为验收门。** 缺 revealZoom 的版本**不予验收**（它只是把 bug 换了个形态）。

实现优先级（一步到位方向）：

1. 后端：新增 `revealZoom`（spacing-aware，复用 `nearestDistance2`）+ 把优先级固化成显式 `visibilityRank` 下发；`minSymbolZoom` 保留。
2. 前端：`symbol` → 拆成 `symbol-core`（symbol-icon，allow-overlap+ignore-placement，**无 text**，复用徽章 sprite）+ `symbol-label`（text-only，保留碰撞，`text-optional`）；显现门槛 `zoom >= max(zSym, minSymbolZoom, revealZoom)`。
3. 交互：6 处 `'symbol'` → `'symbol-core'`；可选加 `symbol-core-hit` circle；`symbol-label` 绝不进 query layers。
4. focus/路网：不动，复用 `symbol-focus-*` + `road-bundle-highlight`（守住"不另起 focus 线"）。
5. circle 路线：**不走**，仅留作徽章 sprite 出问题时的 fallback 记录。

与既有纪律一致：守住 [[feedback_graph_align_to_map_only]]（照搬地图软件、不另造）、[[feedback_no_function_loss_elegant_refactor]]（对等不丢功能再 cutover）、[[feedback_verify_real_not_simulate]]（真实部署症状级验证）、[[feedback_root_cause_no_workaround]]（revealZoom 是根因解，不是调 padding/sort-key 的 workaround）。
