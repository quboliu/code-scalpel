# 方案设计

## 候选方案

### 方案 A：只在 Overview 面板从 GeoJSON 直接读 project

- 优点：改动少。
- 缺点：Project Overview 需要知道原始数据来源，破坏当前 `model` 作为视图数据边界的结构；测试夹具也会更分散。

### 方案 B：扩展 CardsGraphModel 的可选 project meta

- 优点：符合现有 `CardsGraphModel` 汇总视图数据的边界；Overview 只消费 model；未来 native code graph 或 Map GeoJSON project meta 都可复用。
- 缺点：需要更新模型类型与测试夹具。

## 最终方案

采用方案 B。

## 数据结构

- 新增 `CardsProjectMeta`，字段为可选、已清洗后的前端展示数据：
  - `name?: string`
  - `description?: string`
  - `languages: string[]`
  - `frameworks: string[]`
  - `analyzedAt?: string`
  - `gitCommitHash?: string`
- 在 `CardsGraphModel` 增加 `project: CardsProjectMeta | null`。
- 在 `MapGeoJSON.properties` 声明可选 `project?: CardsUaProjectMeta`，用于承接 UA native graph project meta。

## 实施切片

1. 模型切片：从 `data.properties.project` 解析可选 project meta，清洗空白字符串和列表，写入 `CardsGraphModel.project`。
2. 展示切片：Overview 优先展示 `model.project.name/description/languages/frameworks/analyzedAt`；缺失时保持现有标题、统计摘要和派生语言 fallback。
3. Locale 切片：补充 `frameworks`、`projectDescriptionFallback`、`projectAnalyzedAt` 等中英文文案，中文默认自然。
4. 测试切片：模型测试覆盖 `properties.project` 被承载；面板测试覆盖有 meta 和缺失 fallback。
5. 验证切片：运行 focused vitest；若可行运行 `npm run build`。

## 变更点

- `cardsModel.ts`：新增 project 类型、解析函数、模型字段。
- `geojsonApi.ts`：为 `MapGeoJSON.properties.project` 增加类型。
- `CardsProjectOverviewPanel.tsx`：展示真实项目元信息；语言 fallback 保持扩展名派生；新增 frameworks section；日期格式容错。
- `locales.ts`：补齐中英文文案。
- `ua-cards-model.test.ts` 与 `ua-cards-diff-summary-panel.test.tsx`：覆盖新行为。

## 兼容性

- `project` 字段为 nullable；没有 `properties.project` 或 project meta 不完整时不会报错。
- `languages/frameworks` 为空时不展示真实 meta chip；语言仍回落到现有文件扩展名统计。
- 日期非法时显示原始值；空值时不显示分析时间。

## 回滚方案

回滚本次 commit 即可恢复为固定标题与派生统计，不涉及后端、数据库或部署配置。

## 验证方案

- `npm test -- --run web/app/src/__tests__/codesets/ua-cards-model.test.ts web/app/src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx`
- 若依赖与环境允许：`npm run build`

## 边界说明

不修改 LearnPanel、live smoke 脚本、后端接口实现、数据库 schema 或生产配置。
