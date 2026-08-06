# 03 设计：范式空间页布局对齐实例页 + 属性筛选栏 + 动词纠偏（含 01/02 合并，A 级）

- **task-id**：202607161710-paradigm-space-parity
- **需求来源**（2026-07-17 用户截图 PixPin_2026-07-17_02-13-00 批注）：
  1. 空间页没有实例页那样的筛选栏——必须从「范式本身有哪些属性、用户怎么查找」出发设计筛选面板；
  2. 面包屑「My Assets / ✦范式 / 代码集」是无来由且不可达的路径信息，删；
  3. 实例页右侧「选择范式」按钮逻辑不通（页面里全是实例，无范式可选），改叫「提炼」；
  4. 实例视图 ⇄ 范式视图互切时布局骨架必须一致（容器宽度、左栏宽度、标题位置、按钮位置），不许割裂。
- **分工**：codex 按本文档实施；Claude 设计/验收。

## 现状（02）

- `src/modules/paradigms/pages/space-page.tsx` 是三个 kind 路由（`paradigms/{codeset,document,diagram}/page.tsx` 薄包装）的唯一实现。当前结构：居中 `max-w-6xl` hero（radial 顶光 + 面包屑 + 副标题 + 统计条）→ 分隔线 → `ParadigmOriginFilter` 分段控件 + 右侧「选择范式」toggle → AssetGrid。**没有左栏，没有 12 栅格**。
- 实例页骨架（三页同构，以 codesets 为准）：`lg:grid lg:grid-cols-12 lg:items-start lg:gap-6` → `FilterRail`（col-span-3 sticky）+ `main`（col-span-9）→ toolbar 行 `mb-3 flex flex-wrap items-center gap-3`（ParadigmViewTitle + 搜索框 + 移动端筛选钮 + 排序 select + 右侧动作）→ chips → AssetGrid。
- 「选择范式」= `t('paradigms.shelf.selectionMode')`（zh「选择范式」/en「Select paradigms」），使用方：codesets/page.tsx、space-page.tsx、货架 list-page.tsx；doc-collections/page.tsx 与 diagram-sets/list-page.tsx 硬编码「圈选/Select」。
- 可筛属性（`Paradigm` schema + `hydrateShelfItem` 水合）：`origin`（system/user/fusion）、`visibility`（private/public）、`user_edited`（布尔）、`engine`（string|null，图类才有值）、`linkCount`、`currentVersionNo`、`updated_at`、`title/summary`（搜索）。

## 方案（像素级）

### A. 空间页骨架重构（`space-page.tsx` 重写主体）

删除：hero 包装（radial 背景 div）、面包屑整行、副标题 `paradigms.space.subtitle`、统计条（`statLinks` + 出身分布——信息全部由筛选栏计数承接）、`ParadigmOriginFilter` 分段控件（组件本体**保留**，货架页还在用）、`border-t` 分隔行。

新骨架 —— **逐字节复用 codesets 页的类串**：

```tsx
<div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
    <FilterRail
        title={t('workbench.picker.filters')}
        activeCount={activeFilterCount}
        sections={filterSections}
        clearLabel={t('workbench.picker.clearN', { count: activeFilterCount })}
        onClear={clearAll}
        facetButtonClassName="leading-[24px]"
        className="no-scrollbar hidden text-base leading-6 lg:col-span-3 lg:block lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
    />
    <main className="min-w-0 lg:col-span-9">
        {/* toolbar 行：与 codeset-toolbar 同构 */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
            <ParadigmViewTitle kind={kind} active="paradigms" instanceLabel={t(`paradigms.instanceLabel.${kind}`)} />
            <div className="relative min-w-0 flex-1 sm:max-w-xs">{/* Search 图标 + input，类串照抄 codeset-toolbar */}</div>
            <button /* 移动端筛选钮，lg:hidden，照抄 codeset-toolbar（btn rounded-full + activeCount 徽标） */ />
            <label /* 排序 select，照抄 codeset-toolbar 类串 */>
                <option value="updated">{t('paradigms.filters.sortRecent')}</option>
                <option value="links">{t('paradigms.filters.sortLinks')}</option>
                <option value="title">{t('paradigms.filters.sortTitle')}</option>
            </label>
            <div className="ml-auto flex items-center gap-2">{/* 融合 toggle + 已选时的确认钮（现有逻辑原样搬） */}</div>
        </div>
        {/* 移动端折叠 rail：照抄 codesets 的 filtersOpen 块（mb-4 rounded-xl border … lg:hidden） */}
        {/* 主体：isLoading → CardSkeleton×6；isError → 现有 EmptyState；空 → 现有 EmptyState；
            筛选后为空 → EmptyState(title=paradigms.filters.emptyMatched, action=清除筛选)；否则 AssetGrid */}
    </main>
</div>
```

顶层不再自带 `mx-auto max-w-6xl px-*`——容器与页边距完全交给 (dashboard) layout，与实例页同一来源，宽度天然一致。

### B. 筛选栏设计（从范式属性出发，节内 OR、节间 AND，计数按全量 items 算）

新 hook `src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts`（对齐 use-codeset-filters 的形状：返回 `{ filterSections, activeFilterCount, clearAll, filtered, query, setQuery, sort, setSort, filtersOpen, setFiltersOpen }`）：

| 节 | items | 谓词 |
| --- | --- | --- |
| 出身 `t('paradigms.filters.sectionOrigin')` | 系统/手创/融合（`paradigms.origin.*` 现有键，带 `cs-paradigm-dot` 色点 icon） | `paradigm.origin === key` |
| 可见性 `sectionVisibility` | 私有/公开 | `paradigm.visibility === key` |
| 绑定实例 `sectionBinding` | 有绑定/未绑定 | `linkCount > 0` / `=== 0` |
| 打磨 `sectionCuration` | 手工润饰/自动生成 | `user_edited` / `!user_edited` |
| 版本 `sectionVersion` | 已迭代 v2+/初版 v1 | `currentVersionNo >= 2` / `< 2` |
| 引擎 `sectionEngine`（**仅** kind==='diagram' 且去重后 ≥2 个非空 engine 时渲染） | 各 engine 原文 | `paradigm.engine === value` |

- 搜索：`query` 对 `title + summary` 做 lowercase 包含匹配。
- 排序：`updated`（默认，updated_at desc）/ `links`（linkCount desc，平局按 updated desc）/ `title`（`localeCompare(locale)`）。
- 数据获取改为**一次拉全量**：`queryKey: ['paradigms','shelf',kind,'all']`（保持与货架页缓存互通的既有形状），`origin` 参数不再传给服务端，出身过滤全部客户端做；原 per-origin 的 queryKey 变体随之消失。

### C. 动词纠偏（i18n + 三实例页 + 两范式页）

新键 `paradigms.actions.distill` = zh「提炼」/ en「Distill」；`paradigms.actions.fuse` = zh「融合」/ en「Fuse」。

| 位置 | 现状 | 改为 |
| --- | --- | --- |
| codesets/page.tsx toggle | `t('paradigms.shelf.selectionMode')` | `t('paradigms.actions.distill')`（Sparkles 图标不动） |
| doc-collections/page.tsx toggle | 硬编码 圈选/Select | `t('paradigms.actions.distill')` |
| diagram-sets list-page.tsx toggle | 硬编码 圈选/Select | `t('paradigms.actions.distill')` |
| space-page.tsx toggle | `t('paradigms.shelf.selectionMode')` | `t('paradigms.actions.fuse')`（GitCompareArrows 图标不动） |
| 货架 list-page.tsx toggle | `t('paradigms.shelf.selectionMode')` | `t('paradigms.actions.fuse')` |

选中态「取消」（`paradigms.actions.cancel`）与确认钮（`fuseSelected` / 底部「✦ 提取范式」条）**全部不动**。

### D. i18n 增删（messages/en.json + zh.json，两语言同步）

- 新增 `paradigms.filters.*`：`sectionOrigin` 出身/Origin、`sectionVisibility` 可见性/Visibility、`private` 私有/Private、`public` 公开/Public、`sectionBinding` 绑定实例/Linked instances、`bound` 有绑定/Linked、`unbound` 未绑定/Unlinked、`sectionCuration` 打磨/Curation、`edited` 手工润饰/Hand-edited、`auto` 自动生成/Auto-generated、`sectionVersion` 版本/Version、`iterated` 已迭代 v2+/Iterated v2+、`initial` 初版 v1/Initial v1、`sectionEngine` 引擎/Engine、`searchPlaceholder` 筛选范式…/Filter paradigms...、`sortRecent` 最近更新/Recently updated、`sortLinks` 绑定最多/Most linked、`sortTitle` 标题/Title、`emptyMatched` 没有匹配筛选的范式/No paradigms match your filters。
- 新增 `paradigms.actions.distill`、`paradigms.actions.fuse`（值见 C）。
- 删除（改完后必须零引用）：`paradigms.shelf.selectionMode`、`paradigms.space.subtitle`、`paradigms.space.statLinks`。`paradigms.space.statParadigms` 货架页仍用，保留。
- 复用不新造：rail 标题/清除/排序标签用 `workbench.picker.filters` / `workbench.picker.clearN` / `workbench.picker.sort`。

### E. 测试

- 新增 `src/__tests__/paradigms/paradigm-space-filters.test.ts`：hook 谓词纯逻辑（每节筛选命中/计数正确、节间 AND、搜索大小写不敏感、三种排序、clearAll 归零、engine 节仅 diagram 且 ≥2 引擎时出现）。
- 更新引用了「选择范式/圈选/Select paradigms」文案或 `shelf.selectionMode` 键的既有测试（先 grep 再改）。
- 空间页如有快照/渲染测试引用 subtitle/statLinks/面包屑，一并更新。

## 红线（零 diff 域）

- 不动后端仓；不动 `openapi/`；不动 `ParadigmViewTitle.tsx`、`ParadigmSpaceCard.tsx`、`ParadigmOriginFilter.tsx`（货架页还在用）、`FilterRail.tsx`。
- 三个实例页除 toggle 文案行外零 diff；融合选择/提炼圈选的**行为逻辑**零改动（只换标签与布局容器）。
- 货架 list-page.tsx 除 toggle 文案行外零 diff（货架页整体重设计不在本轮）。
- 查询缓存键形状 `['paradigms','shelf',kind,'all']` 必须保留（跨页缓存互通）。

## 完成判据（codex 自查）

1. `npx tsc --noEmit` 零错误；`npm run check` 全绿。
2. `grep -rn "shelf.selectionMode\|space.subtitle\|space.statLinks" src messages` 零命中；`grep -rn "My Assets" src/modules/paradigms` 面包屑零残留（`shelf.myAssets` 键若仅货架页用则不动）。
3. 空间页顶层无 `max-w-6xl`、无 radial hero、无面包屑；`lg:grid-cols-12` + rail `lg:col-span-3` + main `lg:col-span-9` 类串与 codesets 页逐字节一致。
4. 三实例页 toggle 显示 提炼/Distill；空间页与货架页 toggle 显示 融合/Fuse。
5. 红线域零 diff（`git diff --stat` 自查列出全部触碰文件并逐一对照本文档）。

## 回滚

纯前端单 commit，`git revert` 即回滚。

## 验证方案（Claude 验收）

diff review（红线+结构）→ check/gate（显式 exit code）→ 部署 → puppeteer 走查：/codesets 与 /paradigms/codeset 左栏 boundingBox 宽度差 ≤2px、标题 y 差 ≤4px；面包屑文本零出现；筛选栏六节存在性与点击过滤生效；「提炼/融合」标签断言；console error 0；zh + en 双语言截图目测。
