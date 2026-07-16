# 03 方案设计：范式镜像空间

- **task-id**：202607160057-paradigm-mirror-space
- 遵循 01 用户决策：视图翻转开关 + 卡片网格展开 + 旧系统本期不动 + 暂不上顶导

---

## 一、候选方案对比（入口形态，已由用户定案）

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A 视图翻转开关 | 实例列表页顶部「实例 ⇄ ✦范式」分段开关，独立 URL，双向对称 | ✅ 用户选定 |
| B 页内双 Tab | 沿用 diagram-sets 旧 Tab 先例 | ✘ diagram-sets 将出现三 Tab，空间感弱 |
| C 跳转统一货架 | 工具栏按钮跳 `/paradigms?kind=` | ✘ 仍是「另一个页面」，非镜像翻转 |

## 二、最终方案

### 2.1 路由与页面

```
/paradigms/codeset   ┐
/paradigms/document  ├─ 新静态段（Next.js 静态段优先于 /paradigms/[id] 动态段，范式 id 为 UUID 无冲突）
/paradigms/diagram   ┘
```

- 页面实体：`src/modules/paradigms/pages/space-page.tsx`（`ParadigmSpacePage({ kind })`，一个组件三处复用）。
- app 薄壳：`src/app/(dashboard)/paradigms/{codeset,document,diagram}/page.tsx` 各一行 re-export（draft / fuse 先例）。
- `src/modules/paradigms/manifest.ts` appRoutes 补三条声明。

### 2.2 共享翻转开关 `ParadigmSpaceFlip`

`src/components/paradigms/ParadigmSpaceFlip.tsx`（共享组件，一处实现四处挂载——三个实例列表页 + 空间页，遵守「回共享组件做根本解」）：

- Props：`kind: ParadigmAssetKind`、`active: 'instances' | 'paradigms'`。
- 形态：分段控件 `[实例] | [✦ 范式]`，实例侧文案随 kind（代码集 / 文档 / 图），Link 导航：
  - instances → `/codesets`、`/doc-collections`、`/diagram-sets`（复用 `paradigmAssetHref` 同源的 kind→路由映射，抽 `paradigmSpaceHref(kind)` / `instanceListHref(kind)` 进 `paradigm-ui.ts`）
  - paradigms → `/paradigms/${kind}`
- 挂载点：
  - `/codesets`：`page.tsx` 的 `newProjectButton` 按钮簇（`ml-auto flex items-center gap-2`）最左侧。
  - `/doc-collections`：`page.tsx` L103 工具行（DocToolbar 与圈选按钮同排）。
  - `/diagram-sets`：`list-page.tsx` `headerAction` 按钮簇（L76）最左侧；旧「图范式」Tab 原样保留（strangler 保留期，第二批收编后删除）。
  - 空间页：页头右侧，`active='paradigms'`，点「实例」切回。

### 2.3 空间页内容（范式为主体，卡片展开）

- 取数：`api.paradigms.list({ target_kind: kind })` + 逐卡水合 linkCount / 版本号——把 list-page.tsx 的 `hydrateShelfItem`（L33-44）**抽到 `src/modules/paradigms/model.ts` 共享导出**，货架页与空间页同源消费，不复制。
- 卡片：新组件 `ParadigmSpaceCard`（`src/components/paradigms/`）。不能复用 ParadigmShelfCard 的整卡 Link 包裹（展开区内嵌交互元素会造成嵌套可交互冲突）：
  - 头部（徽章 + 标题 + 摘要 + linkCount/版本 footer）点击 → `/paradigms/{id}` 详情；
  - 「绑定实例 (N)」展开钮：首次展开才调 `api.paradigms.listLinks(id)` 并水合资产标题——把 detail-page.tsx 的 `hydrateLinkedAsset`（L41-70）与 `LinkedAsset` 类型**抽到 `src/components/paradigms/linked-assets.ts` 共享**，详情页 BacklinksPanel 与空间卡同源消费；
  - 实例行 → `paradigmAssetHref` 直达实例页；懒加载规避 N+1 全量水合（01 风险 R1）。
- 与货架对等的动线：origin 下拉过滤、圈选融合（≥2 → `/paradigms/fuse?ids=`）、空态/错误态/骨架屏复用 hf 组件族。
- 页头面包屑：`My Assets / ✦ 范式 / {kind 标签}`，「✦ 范式」链接回全类型货架 `/paradigms`。

### 2.4 文档详情页灵魂条（三角补齐）

`/doc-collections/[documentId]/page.tsx` 头部挂 `<ParadigmSoulStrip assetKind="document" assetId={documentId} variant="compact" />`（对齐 diagram 详情页 L256 用法；具体插槽实施时按该页头部结构落位）。

### 2.5 i18n

`messages/zh.json` / `en.json` 的 `paradigms.space.*` 新增：空间标题、翻转开关文案（实例侧复用 `paradigms.targetKind.*`）、绑定实例展开/收起、空态文案。

### 2.6 数据结构 / 接口变更

无。纯前端消费现有端点。

## 三、实施切片

1. **S1 共享抽取**：`hydrateShelfItem` → model.ts；`hydrateLinkedAsset`/`LinkedAsset` → linked-assets.ts；`instanceListHref` → paradigm-ui.ts；详情页与货架页改为消费共享实现（行为保持）。
2. **S2 空间页**：space-page.tsx + ParadigmSpaceCard + 三个 app 薄壳 + manifest + i18n。
3. **S3 翻转开关**：ParadigmSpaceFlip + 四处挂载。
4. **S4 灵魂条补挂**：文档详情页。
5. **S5 单测**：kind→路由映射、`currentParadigmVersionNo` 既有行为保持、space 卡展开懒加载（vitest/jsdom）。
6. **S6 验证**：`npm run gate` → 部署容器 → frontend-verify 走用户真实路径（登录 → /codesets → 翻转 → 展开 → 跳实例 → 切回 → /doc-collections 与 /diagram-sets 同径抽验 → 文档详情灵魂条）。

## 四、兼容性与回滚

- 兼容：不动旧图范式 Tab、不动后端、不动导航类型；`/paradigms` 货架行为保持（仅内部函数抽取）。
- 回滚：纯前端 commit，`git revert` 即回滚，无数据迁移、无 schema 变更。

## 五、后续批次（另立 P 级任务，本任务不执行）

用户 2026-07-16 裁决：旧范式系统「**汲取内容、融合进统一体系、彻底丢弃**」，不做适配层、不搞双轨长存。方向性设计（细案在新任务的 03 里做）：

1. **第二批：图范式（DiagramTemplate）收编**
   - 内容迁移：`diagram_templates(+versions)` 的五分节 body_markdown / sample_context → 统一 `paradigms`（target_kind=diagram，engine 字段现成），出身标 origin；有版本历史的迁为 `paradigm_versions`。
   - 绑定语义对等：DiagramSet 四个绑定列（版本引用 + 快照）与统一 links 的差异——需定案「链接是否要 version-pin + 快照兜底」或由 drawchat 改走 `pkg/paradigmreference/` Resolver 合参（generation/doccreation 已是此路）。
   - 消费路径切换：drawchat `WithParadigmService` 注入改接统一范式；Market `diagram_paradigm` 资产类型退役 ↔ 统一范式 Market 发布（router.go L488 TODO Phase A）需先补齐。
   - 对等清单验收后才 cutover：删表、删 `/diagram-paradigms` 路由、删 DiagramParadigmWorkspace Tab 与绑定面板。
   - P 级硬要求：迁移脚本 + 回滚 SQL + 灰度（先双写只读旧、后切读、最后删）+ 监控（drawchat 注入命中率）。
2. **第三批：写作范式（DocumentTemplate）同原则收编**（前端已是孤儿组件，UI 面更小；`Document.BoundTemplateVersionID` 与 doc-creation distill/paradigm-turn 的消费路径需同样对账）。
3. 待验证事项（新任务 02 现状必须以运行产物取证）：生产库两旧系统存量数据量、drawchat 绑定注入实际使用频度、Market 已发布 diagram_paradigm 资产数。
