# 03 设计：范式速览抽屉——原地浮窗交互 + 双向关联全打通（含 01/02 合并，A 级）

- **task-id**：202607161906-paradigm-peek-drawer
- **需求来源**（2026-07-17 用户裁决）：①范式的呈现全部推翻重来——点击不许页面跳转，一律原地弹出浮窗/卡片，「招之即来，呼之即去」；②双向关联必须可见可浏览：实例页要能看到并浏览绑定的范式，范式呈现里要能看到并跳转绑定的实例。现详情页「跳转后莫名其妙出现表格/表单」的体验判死刑。
- **分工**：codex 按本文档实施；Claude 设计/验收把关。

## 现状（02）

- **范式侧跳转链**：ParadigmSpaceCard:57 与 ParadigmShelfCard:47 都是 `Link → /paradigms/[id]` 整页跳转；落地页 detail-page.tsx = 面包屑（My Assets 又出现）+ 右栏 320px 元数据 `<dl>` + 版本下拉 + 内联编辑表单 = 被判死刑的「表格/表单」。
- **实例侧**：ParadigmSoulStrip 已挂 4 处（codesets/[id]/layout:150 full、doc reader page:184 compact、diagram detail-page:255 compact、studio CanvasPane:479 compact），但点 chip 打开的是内联展开面板（190px 章节导航 + 正文 + 「查看详情」又跳整页）；且**图列表的 DiagramDetailDrawer 和文章列表的 DocPreviewRail 两个高频面没挂**——用户感知「完全看不到绑定」。
- 可复用资产：`fetchLinkedAssets`（范式→实例，含 href/title/kind）、`api.paradigms.listByAsset`（实例→范式，owner-scoped 404→null）、ParadigmMarkdown/badges/PARADIGM_KIND_ICONS、`safeMarkdownFileName`、useAuthStore.user.id（owner 判定）。
- shadcn Dialog z-50；providers.tsx 结构 QueryClient→I18n→Tooltip→children。

## 方案（像素级）

### A. 全局速览抽屉 `src/components/paradigms/ParadigmPeekDrawer.tsx`（新，唯一新增大件）

导出三件：`ParadigmPeekProvider`（挂 providers.tsx 的 TooltipProvider 内层，包 children）、`useParadigmPeek()`（返回 `{ openParadigm: (id: string) => void }`，Provider 外调用要 throw 清晰错误）、内部 Drawer 组件（Provider 自渲染）。

**状态与 URL 同步**：Provider 持 `paradigmId | null`。open 时 `history.replaceState` 在当前 URL 追加 `?paradigm=<id>`（保留其它参数）；close 时移除该参数；Provider mount 时读 `location.search` 有 `paradigm` 参数即自动打开——深链可分享、刷新可还原、路径不变。

**关闭途径**：X 按钮 / 背板点击 / ESC（keydown 监听，open 时才挂）。open 时 `document.body.style.overflow='hidden'`，close 恢复。

**结构与视觉**（亮基调，对标 Linear/GitHub peek）：

```tsx
<div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={title}>
    <div className="absolute inset-0 bg-gray-950/25 backdrop-blur-[2px]" onClick={close} />
    <div className="absolute inset-y-0 right-0 flex w-full max-w-[600px] flex-col bg-white shadow-2xl ring-1 ring-gray-200 dark:bg-gray-950 dark:ring-gray-800">
        {/* header: shrink-0 border-b border-gray-100 px-6 pb-4 pt-5 */}
        {/*   行1: ParadigmGlyph text-[18px] + h2 text-[17px] font-semibold truncate + 右侧 X ghost icon 按钮 */}
        {/*   行2 mt-2: ParadigmKindBadge + ParadigmOriginBadge + vN pill（bg-[var(--cs-paradigm-soft)] 同详情页样式）+ visibility==='public' 时「公开」pill */}
        {/*   summary 存在时 mt-2.5 text-[13px] leading-5 text-gray-500 */}
        {/* body: flex-1 overflow-y-auto px-6 py-5 → ParadigmMarkdown compact dedupeTitle */}
        {/* 绑定实例区: border-t border-gray-100 px-6 py-4 */}
        {/*   标题: ⇄ {t('paradigms.peek.linkedTitle')} (N) —— text-[12px] font-semibold uppercase tracking-wide text-gray-400 */}
        {/*   行: <Link href={asset.href}> flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-gray-50 dark:hover:bg-gray-900 */}
        {/*        kind 图标(PARADIGM_KIND_ICONS h-4 w-4 text-gray-400) + title text-[13px] truncate + kind 标签 text-[11px] text-gray-400 + 右端 ExternalLink h-3.5 仅 hover 显示(opacity) */}
        {/*   空态: {t('paradigms.peek.linkedEmpty')} text-[13px] text-gray-400；loading: Skeleton×2 */}
        {/* footer: shrink-0 border-t border-gray-100 px-6 py-3 flex items-center gap-2 */}
        {/*   融合(outline sm, GitCompareArrows, Link /paradigms/fuse?ids=<id>) + 导出(outline sm, Download, blob 下载复用 safeMarkdownFileName) */}
        {/*   owner（useAuthStore user?.id === paradigm.owner_id）才渲染: 编辑(sm, Link /paradigms/<id>，ml-auto) */}
    </div>
</div>
```

- 数据：复用既有 queryKey 形状 `['paradigms','detail',id]` / `['paradigms','links',id]`（与详情页缓存互通）；版本号用 `['paradigms','versions',id]` 算 vN。loading = header/正文 Skeleton；error = AlertCircle + retry（`paradigms.actions.retry`）。
- 动画：面板 `transition-transform duration-200` 从 `translate-x-full` 进入（mount 后下一帧归零；实现从简，不引第三方）。
- DOM id 全局唯一（useId），初始焦点给 X 按钮。z-[70] 高于 shadcn Dialog(z-50)，保证从图详情 Dialog 内也能浮在其上。

### B. 全部范式查看入口改道抽屉（跳转链归零）

| 入口 | 现状 | 改为 |
| --- | --- | --- |
| ParadigmSpaceCard 标题（:57 Link） | 整页跳转 | button 样式不变，onClick `openParadigm(id)`；卡内「绑定实例」展开区**保留**（扫读用） |
| ParadigmShelfCard（:47 整卡 Link） | 整页跳转 | 整卡改 button/role=button（PARADIGM_CARD_CLASS 与 aria 原样），onClick openParadigm |
| SoulStrip chip | 内联展开面板 | onClick openParadigm；**整删内联面板**（190px 章节导航 grid、查看详情/创建/融合按钮、drawerId 机制约 ~160 行）——这些职能全部并入抽屉。保留：label、chip 视觉（title+vN）、extracting/failed 状态与轮询 |
| 详情页 | 面包屑 + 编辑工作台 | 删面包屑行（nav 整块）；页面**保留**作 owner 编辑/冻结/版本工作台，唯一入口 = 抽屉 footer 的「编辑」（owner 可见） |

### C. 实例侧补挂（双向关联补齐）

1. **DiagramDetailDrawer**（图列表的详情 Dialog）：header 下方插 `<ParadigmSoulStrip assetKind="diagram" assetId={diagram.id} variant="compact" />`（readOnly 也挂；by-asset 404→null 自然隐藏非 owner）。
2. **DocPreviewRail**（文章列表右侧预览栏）：选中 doc 的标题块（:79-84）下方插 `<ParadigmSoulStrip assetKind="document" assetId={doc.id} variant="compact" />`。
3. 既有 4 挂载点自动获得新交互（chip→抽屉），零额外改动。

### D. owner 门禁（顺带关闭登记遗留 ③）

- 抽屉 footer「编辑」仅 owner 渲染。
- detail-page.tsx 的 actions 区（ParadigmEditGate + 冻结按钮）包 owner 判定：非 owner 整区不渲染（后端本就拒绝，这里补前端对等）。

### E. i18n（en/zh 同步）

- 新增 `paradigms.peek.*`：`linkedTitle` 绑定实例/Linked instances、`linkedEmpty` 还没有绑定实例/No linked instances yet、`export` 导出 Markdown/Export Markdown、`edit` 编辑/Edit、`fuse` 融合/Fuse、`close` 关闭/Close（aria）、`loadErrorTitle` 范式加载失败/Failed to load paradigm。
- SoulStrip 整删面板后孤儿键（`soulStrip.sections/noSections/viewDetail/createFrom/createFromTooltip/emptyBody/fuse` 等）先 grep 确认零引用再删；`space.expandLinks/linksEmpty/linksError` 是空间卡展开区在用，**不动**。
- 详情页面包屑删除后 `shelf.myAssets` 若仅剩货架页引用则不动（货架页还在用）。

### F. 测试

- 新 `src/__tests__/paradigms/paradigm-peek-drawer.test.tsx`：①openParadigm 打开抽屉渲染 title/badges；②绑定实例列表从 mock 渲染且行 href 正确；③非 owner 无「编辑」、owner 有；④ESC 与 X 关闭；⑤URL `?paradigm=` 写入/移除。
- 更新受影响旧测试（先 `grep -rn "SoulStrip\|ShelfCard\|SpaceCard" src/__tests__`）。

## 红线（零 diff 域）

- 不动后端 / openapi/；不动 FilterRail、ParadigmViewTitle、use-paradigm-space-filters、融合页、提取管线。
- 实例页面除「插一行 SoulStrip 挂载」外零 diff；detail-page 除面包屑删除与 owner 门禁外零 diff。
- queryKey 形状全部复用既有（detail/versions/links/by-asset），不新造。
- SoulStrip 的 by-asset 轮询（extraction pending/processing 3s）行为保持。

## 完成判据（codex 自查）

1. `npx tsc --noEmit` 零错误；`npm run check` 全绿。
2. `grep -rn 'href={\`/paradigms/\${' src/components/paradigms src/modules/paradigms` 仅剩：抽屉 footer 编辑链、融合链（fuse?ids=）——卡片与 chip 的详情跳转零残留。
3. providers.tsx 挂 ParadigmPeekProvider；六个实例面（codeset layout、doc reader、diagram detail page、DiagramDetailDrawer、DocPreviewRail、studio CanvasPane）都有 SoulStrip 挂载。
4. SoulStrip 内联展开面板代码零残留（grep `drawerId` 零命中）；孤儿 i18n 键零残留。
5. 红线域零 diff 自查（git diff --stat 逐文件对照）。

## 回滚

纯前端单 commit，`git revert` 即回滚。

## 验证方案（Claude 验收）

diff review → check/gate（显式 exit code）→ 部署 → puppeteer：空间页点卡片标题→URL 路径不变仅追加 `?paradigm=`、抽屉出现（含绑定实例行）、ESC/X/背板三途径关闭、点绑定实例行跳到实例页；实例侧 codeset 页 chip→抽屉；doc 列表预览栏与图列表详情 Dialog 内 strip 可见且 chip→抽屉浮在 Dialog 之上；非 owner（公开范式）无编辑钮；console error 0；zh/en 截图目测。
