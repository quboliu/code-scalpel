# 03 设计：范式入口融进标题位（含 01 需求 / 02 现状 合并精简，A 级）

- **task-id**：202607161322-paradigm-entry-title-switch
- **需求来源**（2026-07-17 用户截图批注 + 口头裁决）：右侧独立「文档｜✦范式」分段开关是多余的新造令牌；应在左侧现有标题「文章 119」后加竖分隔线，接着显示「范式 12」（**不带 ✦**，保持两段词+数的对称结构），两段互为切换；代码集、图表同样处理。分工：codex 实施，Claude 设计/规划/验收。

## 现状（02）

三个实例列表页标题块完全同构（`flex items-baseline gap-2 text-lg` + `h1.font-semibold` + `span.text-sm.text-gray-400` 计数）：doc-toolbar.tsx:10-13（文章/feed.length）、codeset-toolbar.tsx:15-21（filtered/total）、DiagramSetsToolbar.tsx:29-32（countText）。旧 ParadigmSpaceFlip 挂在四处（三列表页 + space-page.tsx:88 右上）。

## 方案（像素级）

### 新共享组件 `src/components/paradigms/ParadigmViewTitle.tsx`

```tsx
type Props = {
    kind: ParadigmAssetKind
    active: 'instances' | 'paradigms'
    /** 实例侧标签沿用各页面现有文案（文章/代码集/图谱集），不改名。 */
    instanceLabel: string
    /** 实例侧计数节点：列表页传现成值（如 filtered/total 结构）；空间页可不传，组件自拉。 */
    instanceCount?: ReactNode
}
```

- 范式侧计数：组件内 `useQuery(['paradigms','count',kind], () => api.paradigms.list({target_kind:kind}))` 取 `total`（loading 显示 `…`）。
- 空间页实例计数（instanceCount 未传时自拉，**最轻请求绝不拉全量**）：codeset → projects 单页 list `page_size:1` 取 total（若 domain 只有 listAll 聚合翻页则新加/复用单页方法，不许全量聚合）；document → `docCollections.list()` 取 default collection 后 `listDocuments` 的 total；diagram → `api.diagramSets.list({scope:'mine', page_size:1})` 取 total。
- 渲染（active 侧 = 页面唯一 h1；非 active 侧 = Link，同字号同字重、灰色、hover 变深；**无 ✦**）：

```tsx
<div className="flex items-baseline gap-2 text-lg">
    {/* 实例段 */}
    {active === 'instances'
        ? <h1 className="font-semibold leading-7">{instanceLabel}</h1>
        : <Link href={instanceListHref(kind)} className="font-semibold leading-7 text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-gray-100">{instanceLabel}</Link>}
    <span className="text-sm font-normal tabular-nums text-gray-400">{instanceCount ?? '…'}</span>
    {/* 竖分隔线 */}
    <span aria-hidden className="mx-1 h-4 w-px self-center bg-gray-200 dark:bg-gray-700" />
    {/* 范式段 */}
    {active === 'paradigms'
        ? <h1 className="font-semibold leading-7">{t('paradigms.moduleLabel')}</h1>
        : <Link href={paradigmSpaceHref(kind)} className="font-semibold leading-7 text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-gray-100">{t('paradigms.moduleLabel')}</Link>}
    <span className="text-sm font-normal tabular-nums text-gray-400">{paradigmTotal ?? '…'}</span>
</div>
```

### 四个挂载点

1. **doc-toolbar.tsx**：标题 div（:9-13）整体替换为 `<ParadigmViewTitle kind="document" active="instances" instanceLabel={locale==='zh'?'文章':'Articles'} instanceCount={isLoading?'…':feed.length} />`。
2. **codeset-toolbar.tsx**：同法，instanceCount 传现有 `filtered.length (+ / total)` 的 ReactNode。
3. **DiagramSetsToolbar.tsx**：同法，instanceCount 传 countText。
4. **space-page.tsx**：删右上角旧 Flip（:88 区）与 26px `<h1>`（ParadigmGlyph 大标题行），改为 `<ParadigmViewTitle kind={kind} active="paradigms" instanceLabel={t('paradigms.instanceLabel.'+kind)} />`（同 text-lg 规格，与列表页完全镜像）；面包屑、副文案、统计条保留，但统计条**去掉「N 个范式」项**（与标题计数重复），保留 ⇄ 绑定与出身分布。

### 删除清单

- `ParadigmSpaceFlip.tsx` 整删 + barrel（components/paradigms/index.ts）导出行；三个列表页与空间页的旧引用（codesets/page.tsx:9,56、doc-collections/page.tsx:18,104、diagram-sets list-page.tsx:24,71、space-page.tsx:15,88）。
- i18n：`paradigms.space.flipAria` 六语言删（仅 Flip 使用）；`paradigms.space.statParadigms` 若统计条项删后零引用则六语言删。
- 测试：删/改引用 ParadigmSpaceFlip 的断言（`grep -rn ParadigmSpaceFlip src/__tests__ e2e`）；`paradigm-space-hrefs.test.ts` 的 `instanceListHref/paradigmSpaceHref` 函数测试**保留**；新增 `paradigm-view-title.test.tsx`：① active 侧渲染为 h1、非 active 侧为 Link 且 href 正确；② 范式计数从 mock 的 api.paradigms.list total 渲染；③ 无 ✦ 字符。

### 完成判据（codex 自查）

1. `npx tsc --noEmit` 零错误；`npm run check` 全绿。
2. `grep -rn "ParadigmSpaceFlip" src e2e` 零命中；`grep -rn "flipAria" src messages` 零命中。
3. 四类页面标题结构统一为「实例名 N ｜ 范式 M」，无 ✦，无右侧独立开关。
4. 红线零 diff：src/components/paradigms/ 下除 ParadigmViewTitle.tsx（新增）、ParadigmSpaceFlip.tsx（删除）、index.ts（barrel）外其它文件不动；不动后端仓；不改各页面实例标签文案。

## 回滚

纯前端单 commit，git revert 即回滚。

## 验证方案（Claude 验收）

diff review（红线+结构）→ check/gate → 部署 → frontend-verify：四页标题位截图、点击两段互切 URL 正确、无独立开关残留、console error 0。

---

## 验收修正（2026-07-16）

- 原稿第 51 行空间页实例标签误用 `paradigms.targetKind.*`（文档/图集），与列表页现有文案（文章/图谱集）在镜像两侧不一致，违背本设计「沿用各页现有文案」原则。验收时新增 `paradigms.instanceLabel.{codeset,document,diagram}`（代码集/文章/图谱集 · Codesets/Articles/Diagram sets）并改由该键取值，保证同一段落在互切两侧同名。此为设计缺口，非 codex 实施偏差。
