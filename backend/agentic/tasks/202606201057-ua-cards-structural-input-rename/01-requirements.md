# 01 需求分析 · UA Cards 结构模型输入类型扶正（保形重构）

任务 id：`202606201057-ua-cards-structural-input-rename`
任务级别：A（重构、多文件、跨模块类型依赖调整，但严格保形不改行为）

## 背景

Cards 结构模型唯一 builder `buildUaCardsModel` 当年是为「蹭地图视图产物」写的，
形参类型直接用了地图模块的 `MapGeoJSON`（来自 `../../map/_map/lib/geojsonApi`，
feature 带地理 geometry）。两条数据路都喂它：

1. 真实地图路：`fetchMapGeoJSON()` 返回的 `MapGeoJSON`（含 geometry + id + properties）；
2. native 路：`cardsUaCodeAdapter.ts` 的 `projectCodeGraphToGeoJSON`，
   为了满足 `GeoJSON.Feature` 的类型，**伪造了 dummy `geometry: { type:'Point', coordinates:[0,0] }`**。

但 `buildUaCardsModel` 实测**零 geometry / coordinates 引用**，只读 `feature.properties`
（kind-tagged 属性包）与顶层 `properties.project`。于是产生两笔语义不诚实的技术债：

- 误导命名：形参叫 `MapGeoJSON`，让人以为 builder 依赖地图几何；
- 伪造数据：native adapter 为了过类型，造一堆永不被读取的 dummy geometry。

## 目标

把这笔技术债从「妥协」扶正成「好设计」，**保形（行为完全不变）**：

1. 在 cards 模块内定义诚实的**中性输入类型**（feature 集合，每个 feature 是
   kind-tagged 属性包，geometry 不属于契约）。
2. `buildUaCardsModel` 形参类型从 `MapGeoJSON` 改为中性类型，**建模逻辑一行不改**。
3. native adapter 去掉伪造的 dummy geometry，产出中性类型，**解除 cards→map 的类型依赖**。
4. 真实地图路保持工作：`MapGeoJSON` 在 TS 结构化类型下应可赋值给中性类型，
   地图路调用点最好零改动。

## 非目标

- 不改 `buildUaCardsModel` 的任何建模逻辑（分层 / 聚合 / 布局 / 关系投影全部保持）。
- 不改地图视图自身，不改 `geojsonApi.ts` 的 `MapGeoJSON` 定义。
- 不改两路产出的 `CardsGraphModel` 结构与数值（对等 cutover 才算保形）。
- 不做任何运行时行为变化、不做性能优化、不动 docker / 部署。

## 用户故事

- 作为后续维护本模块的工程师，我看到 `buildUaCardsModel` 的形参是
  `CardsStructuralInput` 而不是 `MapGeoJSON`，能立刻明白 builder 吃的是中性结构数据、
  与地图几何无关，不会被误导去维护根本不存在的几何依赖。
- 作为 native 路的实现者，我不需要再为「过 GeoJSON 类型」伪造永不被读取的 dummy geometry，
  adapter 产出与它真正表达的语义一致。

## 输入输出

- 输入：UA 结构数据（地图路的 `MapGeoJSON` 或 native 路 adapter 产出的中性结构）。
- 输出：`CardsGraphModel`（结构、字段、数值与改前完全一致）。

## 影响范围

- `cards/lib/cardsModel.ts`：新增中性类型定义；`buildUaCardsModel` / 内部 parse 函数 /
  `featureLabel` 的形参类型；移除对 `MapGeoJSON`、`GeoJSON.` 命名空间的依赖。
- `cards/lib/cardsUaCodeAdapter.ts`：移除 dummy geometry 与 `MapGeoJSON` import，产出中性类型。
- 地图路调用点 `CardsGraphPage.tsx:105`：依赖 `MapGeoJSON` 结构可赋值给中性类型，预期零改动。
- 测试：全部既有 ua-cards 用例预期零改动（fixture 仍以 `MapGeoJSON` / 序列化 JSON 形式提供，
  结构可赋值），保持绿即「保形」硬证据。

## 约束

- 保形重构、不丢功能、对等才 cutover、绝不优雅降级、直击根因。
- 每个 TS 赋值兼容性假设都要在 `npm run build` 里验证，不许假设结构化赋值一定通过。
- 不跑 docker / 部署（主持做 live 两路渲染验收）；不 push。

## 风险

- TS 结构化赋值兼容性：`MapGeoJSON.Feature.properties` 是 `{...} | null`，
  中性类型 properties 必须接受 null，否则地图路赋值失败 → 需在类型设计上处理并由编译器验证。
- 内部函数 `parseGeoJSON` / `projectCodeGraphToGeoJSON` 重命名风险：均为非导出内部函数，
  无外部引用（已 grep 确认），重命名零行为风险。

## 验收

- `npm test -- ua-cards` 全部既有用例保持绿（行为没变 = 保形硬证据）。
- `npm run build` 类型全通（尤其地图路调用点零改动仍编译）。
- cardsModel.ts 与 cardsUaCodeAdapter.ts 不再 import `MapGeoJSON`，不再出现 dummy geometry。
