# 03 方案设计 · UA Cards 结构模型输入类型扶正（保形重构）

## 现状关键事实（已在真实代码逐条验证）

- `buildUaCardsModel(data: MapGeoJSON)` 实测**零** `geometry` / `coordinates` 引用
  （`grep` 验证），只读：
  - `data.features`（数组）
  - 每个 `feature.properties`（`as Record<string, unknown> | undefined` 后 `if (!props) continue`）
  - `feature.id`（仅 `featureLabel(feature: GeoJSON.Feature)` 用于诊断 label）
  - `data.properties?.project`（顶层 project meta）
- `@types/geojson`：`GeoJsonProperties = { [name: string]: any } | null`；
  `Feature.id?: string | number`；`Feature.properties: P`（必填但可空）；
  `Feature.geometry: G`（必填）。
- 调用点：
  - 地图路 `CardsGraphPage.tsx:105` `buildUaCardsModel(geojson)`，`geojson: MapGeoJSON`；
  - native 路 `cardsUaCodeAdapter.ts:56`；
  - 测试 `ua-cards-model.test.ts`：fixture 声明为 `MapGeoJSON`（带 geometry），仅断言 model 输出。
- native adapter 的 `projectCodeGraphToGeoJSON` / `propertiesFeature` 为非导出内部函数，
  无任何外部 import（grep 确认）；其测试断言 `model.*`，**不**断言中间 geometry。
- `tsconfig` `strict: true`（strictNullChecks 开），null/undefined 区分严格。

## 候选方案对比

### 方案 A（采用）：cards 模块内定义中性类型，builder 形参改类型，adapter 去 geometry

- 中性类型 `CardsStructuralFeature` / `CardsStructuralInput` 定义在 `cardsModel.ts` 并导出，
  adapter 从 `./cardsModel` import。
- 优点：builder 与其输入契约同文件，cards→map 类型依赖被彻底切断（cardsModel.ts 与
  cardsUaCodeAdapter.ts 都不再 import `MapGeoJSON` / 用 `GeoJSON.` 命名空间）；保形。
- 缺点：无。

### 方案 B（否决）：新建独立类型文件 `cardsStructuralInput.ts`

- 多一个文件、多一层 import，对这种「输入契约属于 builder」的语义并无收益。否决。

### 方案 C（否决）：保留 `MapGeoJSON` 形参，只在 adapter 去 geometry

- 无法去掉误导命名与 cards→map 依赖，技术债只还一半。否决。

## 最终方案（方案 A）

### 中性类型定义（放 `cards/lib/cardsModel.ts`，紧邻 `buildUaCardsModel`）

```ts
export type CardsStructuralFeature = {
    id?: string | number
    // kind-tagged 属性包——builder 唯一读取的载荷。
    // 可空（| null）以兼容地图路 GeoJSON 的可空 properties。
    properties?: Record<string, unknown> | null
    // geometry 不属于结构契约；声明为可选只为兼容地图路赋值，builder 从不读取。
    geometry?: unknown
}

export type CardsStructuralInput = {
    features: CardsStructuralFeature[]
    properties?: { project?: unknown }
}
```

### 赋值兼容性论证（最终由 `npm run build` 判定）

- `MapGeoJSON` → `CardsStructuralInput`：
  - `Feature[]` → `CardsStructuralFeature[]`：`Feature` 多带的 `type` / `geometry` 在
    类型间赋值下属冗余字段，允许；`Feature.properties`（`{...}|null`）可赋给
    `Record<string,unknown> | null | undefined`；`Feature.id?` 可赋给 `id?`。✓
  - `MapGeoJSON.properties`（`{ layoutVersion?,…, project?: unknown } | undefined`）→
    `{ project?: unknown } | undefined`：少要求字段、可赋。✓
- builder 内 `feature.properties as Record<string, unknown> | undefined`：
  源 `Record<string,unknown> | null | undefined` ⊇ 目标 `Record<string,unknown> | undefined`，
  目标是源的子集 → 向下 `as` 断言合法，**该行一字不改**。✓
- 为什么 properties 选「可选 + 可空」而非任务草图的 `properties: Record<string, unknown>`（必填非空）：
  必填非空会让地图路 `{...}|null` 因 null 分支无法赋值；可选可空既兼容地图路，
  又与 builder 既有防御性读取（`if (!props) continue`）完全对齐，且保证上面的 `as` 断言合法。
- 为什么显式声明 `geometry?: unknown`：让带 geometry 的 fixture / 地图 feature 即便作为
  fresh literal 也不触发 excess-property-check；自文档化「几何被容忍但不属契约」。

### 变更点

`cards/lib/cardsModel.ts`
- 删除 `import type { MapGeoJSON } from '../../map/_map/lib/geojsonApi'`。
- 紧邻 `buildUaCardsModel` 新增 `CardsStructuralFeature` / `CardsStructuralInput`（导出）。
- `buildUaCardsModel(data: MapGeoJSON)` → `(data: CardsStructuralInput)`。
- 内部 `parseGeoJSON(data: MapGeoJSON, …)` → `parseStructuralInput(data: CardsStructuralInput, …)`
  （非导出，仅为诚实命名；逻辑零改），更新唯一调用点。
- `featureLabel(feature: GeoJSON.Feature)` → `(feature: CardsStructuralFeature)`（只读 `id`，逻辑零改）。
- 改完 cardsModel.ts 不再出现 `MapGeoJSON` 与 `GeoJSON.` 命名空间。

`cards/lib/cardsUaCodeAdapter.ts`
- 删除 `import type { MapGeoJSON }`，改从 `./cardsModel` import `CardsStructuralFeature` /
  `CardsStructuralInput`。
- `projectCodeGraphToGeoJSON(…): MapGeoJSON` → `projectCodeGraphToStructuralInput(…): CardsStructuralInput`
  （非导出，诚实命名），更新调用点与局部变量名。
- `const features: GeoJSON.Feature[]` → `CardsStructuralFeature[]`；四个 `*Feature` helper 返回
  类型 `GeoJSON.Feature` → `CardsStructuralFeature`。
- `propertiesFeature` 去掉伪造的 `geometry` 与 `type:'Feature'`，返回 `{ id, properties }`。
- 顶层返回去掉 `type:'FeatureCollection'`，返回 `{ features, properties: { project } }`。
- 更新 adapter 头部注释（不再说 MapGeoJSON / GeoJSON，改述中性结构输入）。

### 实施切片（单一垂直切片，保形）

类型与 geometry 同属一笔不可分割的保形改动，作为单切片实施：
定义中性类型 → 改 builder 形参/内部命名 → 改 adapter 去 geometry → `build` + `test` 验证。

### 接口/数据结构变更

- 新增导出类型 `CardsStructuralFeature` / `CardsStructuralInput`（cards 模块内部公共面）。
- `buildUaCardsModel` 形参类型变更（运行时签名不变：仍是单一对象参数）。
- `CardsGraphModel` 输出**无任何变更**。

### 兼容性 / 回滚

- 兼容性：纯类型 + 去伪造数据，运行时行为不变；两路调用点向后兼容。
- 回滚：`git revert` 单个 commit 即可，无数据/接口迁移。

### 测试影响（保形核心）

- 预期**零测试改动**：
  - `ua-cards-model.test.ts` / `ua-cards-code-source-fallback.test.tsx` 的 fixture 以
    `MapGeoJSON`（带 geometry）或序列化 JSON 提供，结构可赋值 / 运行时解析，均不受影响。
  - 三个 native-adapter 测试断言 `model.*`，不断言中间 geometry（已 grep 确认），无需改。
- 「不再产 geometry」由类型层（中性类型无几何契约 + adapter 不再 emit）保证；
  既有 adapter 测试保持绿即证明两路 model 对等（保形）。
- 不新增戳私有内部投影函数的脆弱测试（会变成测实现细节，背离保形 = 行为不变 + 既有测试绿）。

### 验证方案

- `npm test -- ua-cards`：全部既有用例绿。
- `npm run build`：类型全通（重点看地图路调用点零改动仍编译）。
