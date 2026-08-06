# 05 交付总结与闭环

## 任务目标

/market 富预览重构：Quick-look 弹窗 + 类型卡渲染 + engine/tag/sort 筛选 + 页码分页 + 后端 Asset DTO 富化。

## 已完成

### 后端（pkg/api/market/）

- `dto.go`：`Asset`/`AssetResponse` 新增 `description/summary/thumbnail/source/source_kind/tags/visibility/icon/color/category/namespace/language`（全 omitempty）；`ListAssetsFilter` 新增 `Engine/Tag/Sort`；新增 `AssetSort` 枚举。
- `service.go`：5 个 lister 改吃整个 filter，加 engine/tag facet 过滤（diagram Preload Tags + 子查询 tag；doc tags LIKE；codeset language；skill category；paradigm engine）；新增 `sortAssets`/`diagramThumbnailURL`/`diagramUserTags`/`firstLine`/`parseJSONStringArray`；5 个转换器富化。
- `handler.go`：解析 engine/tag/sort，新增 `parseAssetSort`。
- `service_test.go`：补 `diagram_tags` 测试建表（Preload 依赖）。

### 前端（web/app/src/）

- `lib/api.ts`：`MarketAsset` 补富字段、`MarketAssetSort` 类型、`MarketListAssetsParams` 加 engine/tag/sort、`listAssets` 透传。
- 新增 `components/market/MarketTypeCards.tsx`：`MarketDocCard/MarketSkillCard/MarketCodesetCard/MarketParadigmCard` + `toDiagramSetRow`。
- 新增 `components/market/MarketQuickLook.tsx`：Radix Dialog 按 kind 预览 + Fork/借用 + 打开完整页深链。
- 重写 `app/(dashboard)/market/page.tsx`：类型卡分发、Quick-look、engine/tag/sort 筛选条、页码分页。
- `lib/i18n.tsx`：market.* 区域增中英 key（retry/engine*/sort*/facet*/分页/quicklook*）。

## 未做 / 偏离 / 风险

- **偏离**：原意「抽源页 DocCard/SkillCard/CodesetCard 让源页复用」未做双向复用。改为 Market 专用只读类型卡消费富化 MarketAsset（diagram 仍直接复用 DiagramCard）。原因：源页卡与页面 state（Link/gradient/可见性 hooks）强耦合，直接抽取改动源页回归风险高。后续如需统一可单开任务。
- **tsc 未跑**：worktree 无 node_modules，前端只做了静态人工审查（import 全用、prop 契约逐一核对）。组长需在有 node_modules 的环境跑 tsc + live 验收。
- **包内单测 stale-base 失败**：`TestMarketOnlyPublicAssets` total 期望与 worktree base 谓词不一致，属预存在失败（base 早于 main bcd27c8），rebase 到 main 后应自然消解；本任务改动不新增失败。

## 闭环结论

代码侧改动完成、后端 build/vet 通过。前端因环境缺 node_modules 无法 tsc，已完成静态审查。live 验收 + tsc 由组长执行。**最小闭环达成，待组长集成验证。**
