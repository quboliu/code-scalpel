# 01 需求分析 —— /market 富预览重构

## 背景

`/market`（社区资产广场）现状过于简陋：

- 后端 `MarketAsset` 只有 `id / title / engine / owner_id / 时间`，信息密度低。
- 卡片只显示图标 + 标题 + 引擎 + 时间。
- 筛选只有类型 + 标题搜索。
- 分页是「加载更多」追加式。
- 点击卡片跳转有 bug：skill 跳 `/skills` 列表、diagram_paradigm 跳 `/diagram-sets` 列表，均丢失具体资产上下文。

## 目标

1. **Quick-look 弹窗预览**：点卡片不跳走，在 Market 内弹出 Radix Dialog 预览，复用各类型预览能力 + Fork/借用 + 「打开完整页」深链。
2. **按类型复用源页卡渲染**：DiagramCard 直接复用；doc/skill/codeset/paradigm 各自类型卡渲染。
3. **筛选增强**：engine 下拉 + tag/category/语言 facet 过滤 + 排序下拉（最新/最早/名称）。
4. **页码分页**取代「加载更多」。
5. 后端 Asset DTO 富化，前端 `MarketAsset` 同步。

## 非目标

- 不重写 Market 的服务端读模型（继续跨类型内存合并 + 切页）。
- 不做全文检索、不做 facet 聚合统计。
- 不引入 skill 资产的独立详情路由（暂链 `/skills`）。

## 用户故事

- 作为浏览者，我点 Market 卡片能就地看预览（图缩略图、文档摘要、技能/代码集元数据），决定要不要复刻/借用，无需被甩到别的页面。
- 作为浏览者，我能按引擎、标签/分类、排序方式过滤，并用页码翻页。

## 影响范围

- 后端：`pkg/api/market/`（dto / service / handler / 测试 schema）。
- 前端：`web/app/src/lib/api.ts`、`web/app/src/app/(dashboard)/market/page.tsx`、新增 `web/app/src/components/market/*`、`web/app/src/lib/i18n.tsx`（仅 market.* 区域）。

## 约束

- 不动 deployments/、不起服务、不 docker compose。
- 不 commit/push（组长负责集成验证）。
- i18n 只增删 market.* key，减少与其它分支冲突。

## 风险

- 抽取源页卡可能引入源页回归 → 采用 Market 专用类型卡规避（见 03 设计取舍）。
- worktree 无 node_modules，无法跑 tsc，前端只能静态人工审查。

## 验收

- 后端 `go build ./pkg/api/market/...` 通过、`go vet` 干净。
- 前端类型/导入路径人工审查通过；live 验收由组长执行。
