# 01 需求分析 —— doc-collections 卡片彩虹封面去除与提质感

- task-id: `202606050108-doc-collections-card-cover-cleanup`
- 级别：A（前端 UI 组件改动，跨 2 个文件，不涉及数据库/接口/鉴权）
- 触发来源：用户经 `/ui-ux-pro-max` 反馈 —— `http://192.168.67.3:3000/doc-collections` 的「彩虹封面比较乱和丑，建议去掉并进一步美化、提高质感」。

## 背景

`/doc-collections`（Document 知识库）页文章卡片（DocCard）与模板卡片（ParadigmGalleryCard）顶部各有一条 88px 的封面色条，颜色由 `coverGradient(seed)` 按 doc/paradigm id 做 hash 映射到 HSL 双色渐变。结果是整个网格里每张卡顶着一条不同色相的浅色渐变（绿、粉、蓝、黄……），并排时形成「彩虹」，视觉杂乱、廉价感强，与正文区的克制排版冲突，也与仓库正在推进的 HF 级商业审美方向（中性、黑主按钮、清爽数据行）相悖。

## 目标

1. 去除文章卡与模板卡顶部的 hash 彩虹封面色条。
2. 用「中性图标块内联」方案替代：文档图标/emoji 收进左上角中性圆角小图标块，与标题同排；卡片回归内容优先的纯白卡，靠排版与留白出质感。
3. 两个 Tab（文章视图 / 模板视图）保持一致处理。

## 非目标

- 不改 Diagrams 页的 `DiagramParadigmWorkspace` 卡（同样用 coverGradient，但不属本页，列为可选 follow-up）。
- 不删 `lib/tag-color.ts` 的 `coverGradient` 函数（仍被 Diagrams 页引用，删了会破坏其它页与单测）。
- 不改列表视图（DocListItem 本就无封面色条）。
- 不改 tag pill 配色（tagColor 不动）。

## 用户故事

作为知识库用户，我打开 `/doc-collections` 浏览大量文档卡片时，希望整页观感统一、克制、有质感，而不是被一排杂乱的彩色封面条干扰注意力，从而能更快聚焦标题与内容本身。

## 输入输出

- 输入：现有 DocumentItem / ParadigmListItem 数据（含 icon/title、is_pinned、tags 等）。
- 输出：去色条、图标内联的新卡片渲染；功能（打开/置顶/归档/删除/发布、标签点击、范式控制、hover 预览）全部保留。

## 影响范围

- `web/app/src/app/(dashboard)/doc-collections/page.tsx` —— DocCard 渲染 + import。
- `web/app/src/components/doc-collection/ParadigmWorkspace.tsx` —— ParadigmGalleryCard 渲染 + import。

## 约束

- 不丢功能（置顶可视指示、右上菜单、hover markdown 预览、范式控制等必须等价保留）。
- 触控目标 ≥ 标准；右上菜单按钮不与标题文字重叠。
- 纯亮色方案即可（仓库当前以亮色为主），但保留 dark 下不破样式。

## 风险

- 置顶 Pin 指示原为顶部色条上的悬浮徽标，去色条后需重新安置，避免与图标块/标题/菜单重叠。
- 去掉色条后卡片高度变化，模板卡 `min-h` 需复核以保持网格行内等高观感。

## 验收

- live 截图：`/doc-collections` 文章视图与模板视图均无彩虹色条，卡片为统一纯白 + 左上中性图标块。
- console error = 0；`npm run build` / lint 通过；既有 tag-color 单测仍绿。
- 置顶卡仍可一眼分辨；右上菜单、标签、范式控制、hover 预览功能可用。
