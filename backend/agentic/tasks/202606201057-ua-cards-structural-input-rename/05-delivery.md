# 05 交付总结与闭环 · UA Cards 结构模型输入类型扶正（保形重构）

## 任务目标

把 Cards 结构模型 builder 的输入类型从「假装是地图 GeoJSON」（`MapGeoJSON`）扶正为
诚实的中性结构输入类型，并去掉 native adapter 为过类型而伪造的 dummy geometry。
保形重构：行为完全不变，只还语义不诚实的技术债。

## 变更说明

仅改两个源文件，零测试文件改动。

### `cards/lib/cardsModel.ts`

- 删除 `import type { MapGeoJSON } from '../../map/_map/lib/geojsonApi'`。
- 紧邻 `buildUaCardsModel` 新增并导出中性输入类型：

  ```ts
  export type CardsStructuralFeature = {
      id?: string | number
      properties?: Record<string, unknown> | null  // kind-tagged 属性包，builder 唯一读取的载荷
      geometry?: unknown                            // 不属契约，仅为地图路可赋值而保留为可选
  }
  export type CardsStructuralInput = {
      features: CardsStructuralFeature[]
      properties?: { project?: unknown }
  }
  ```

- `buildUaCardsModel(data: MapGeoJSON)` → `(data: CardsStructuralInput)`。
- 内部 `parseGeoJSON(data: MapGeoJSON, …)` → `parseStructuralInput(data: CardsStructuralInput, …)`
  （非导出，诚实命名，逻辑零改），更新唯一调用点。
- `featureLabel(feature: GeoJSON.Feature)` → `(feature: CardsStructuralFeature)`（只读 `id`，逻辑零改）。
- 建模逻辑（分层 / 聚合 / portal / 关系投影 / ELK·d3 布局）一行未动。
- 改后文件不再出现 `MapGeoJSON` / `GeoJSON.` 命名空间。

### `cards/lib/cardsUaCodeAdapter.ts`

- 删除 `import type { MapGeoJSON }`，改从 `./cardsModel` import
  `CardsStructuralFeature` / `CardsStructuralInput`。
- `projectCodeGraphToGeoJSON(…): MapGeoJSON` → `projectCodeGraphToStructuralInput(…): CardsStructuralInput`
  （非导出，诚实命名），更新调用点与局部变量名 `geojson` → `structural`。
- `features: GeoJSON.Feature[]` → `CardsStructuralFeature[]`；四个 `*Feature` helper 返回类型同步。
- `propertiesFeature` **去掉伪造的 `geometry: {type:'Point',coordinates:[0,0]}` 与 `type:'Feature'`**，
  返回 `{ id, properties }`。
- 顶层返回去掉 `type:'FeatureCollection'`。
- 头部注释更新为「投影到中性 CardsStructuralInput」。

## 关键发现 / 决策

- **`MapGeoJSON` 结构可赋值给中性类型（编译器实测确认，非假设）**：地图路调用点
  `CardsGraphPage.tsx:105` **零改动**仍编译通过。
- properties 选「可选 + 可空」（`Record<string, unknown> | null`）而非任务草图的必填非空：
  因 `GeoJsonProperties = {…} | null`，必填非空会让地图路 null 分支无法赋值；
  可选可空既兼容地图路，又对齐 builder 既有 `if (!props) continue` 防御读取，
  并保证 `feature.properties as Record<string, unknown> | undefined` 断言（目标 ⊆ 源）仍合法，
  故 builder 该行一字未改。
- **「native adapter 测试更新为无 geometry」实际无需改动**：经 grep 核实，三个 native-adapter
  测试断言的是 `model.*`（stats/packages/files/symbols/relations/project），**从不**断言中间 geometry；
  它们保持绿即证明 native 路 model 对等。`fetchMapGeoJSON` 的 fallback fixture 是序列化 JSON，
  与本次类型改动无类型交互。「不再产 geometry」由类型层（中性类型无几何契约 + adapter 不再 emit）
  与全套 adapter 测试绿共同保证；未新增戳私有投影函数的脆弱测试（避免测实现细节、背离保形）。
- **解除 cards→map 类型依赖**：`cardsModel.ts` 与 `cardsUaCodeAdapter.ts` 改后均不再 import
  `MapGeoJSON`、不再用 `GeoJSON.` 命名空间。

## 验证结果

- `tsc --noEmit`：改动引入 **0** 条新类型错误（stash diff 与 base 完全一致；6 条 pre-existing
  均在无关测试文件）。我触碰的文件 + 地图路调用点 + model/fallback/adapter 测试全部类型干净。
- `npx vitest run ua-cards`：**58 文件 / 261 用例全绿，零测试改动**（保形硬证据）。
- `npm run build`（`next build`）：`✓ Compiled successfully` + 类型检查通过 + 34 静态页生成，全绿。

## 闭环结论

任务**已闭环**。保形重构达成：技术债（误导命名 `MapGeoJSON` + 伪造 dummy geometry）已扶正为
诚实中性输入契约，两路（地图路 / native 路）产出的 `CardsGraphModel` 行为与改前完全一致，
类型门禁 / 保形单测 / 构建门禁三项齐过。

- commit：见 `commands.md` 记录的 hash（`refactor(cards): …`，正文中文）。
- 未 push（按约束）；未跑 docker / 部署（live 两路渲染由主持验收）。
- 无遗留 blocker。pre-existing 的 6 条测试文件类型错误与本任务无关，可作为单独清理项另立任务。
