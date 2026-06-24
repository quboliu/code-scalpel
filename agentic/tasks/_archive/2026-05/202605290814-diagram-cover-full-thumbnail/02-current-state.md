# 02 现状分析 — 封面为什么只显示一部分

## 渲染入口

- 列表页 `web/app/src/app/(dashboard)/diagram-sets/page.tsx:172` 渲染 `<DiagramCard>`
- 卡片组件唯一实现：`web/app/src/app/(dashboard)/workbench/draw/components/library/DiagramCard.tsx`
  - 由 diagram-sets 列表与 workbench/draw 图库**共用**

## 封面框

`DiagramCard.tsx:165-169` —— `<button>` 容器：
```
className="block aspect-[16/9] w-full overflow-hidden border-b border-border/60"
```
固定 16:9，`overflow-hidden`。

## 三条缩略路径与裁切根因

### 路径 1：后端预渲染 SVG（优先）—— 裁切根因 A
`DiagramCard.tsx:175-181`
```
<img ... className="h-full w-full object-cover transition group-hover:scale-105" />
```
- `object-cover` = **裁切填满**，非 fit。竖长/方形图被横切或纵切 → 只显示一部分。

### 路径 2：前端 GraphRenderer 实时渲染 —— 裁切根因 B
`DiagramCard.tsx:184-192`
```
<div className="... relative h-full w-full overflow-hidden ...">
  <div className="absolute inset-0 origin-top-left scale-[0.55]">
    <GraphRenderer ... className="h-[182%] w-[182%] ..." />
  </div>
</div>
```
- 渲染器放大到 182% 再外层 scale 0.55，net 100% 但 `origin-top-left` + `overflow-hidden`
  → 本质是**左上角对齐的填充裁切**，同样切掉图的右/下部分。

### 路径 3：excalidraw/drawio / 不可渲染 → 彩色占位（无缩略，不在本次范围）

## GraphRenderer 自身的 contain 能力

`web/app/src/components/graph-renderer/index.tsx:119-124` 已是 contain 友好：
```
className="flex items-center justify-center p-4 [&>svg]:max-w-full [&>svg]:h-auto"
```
flex 居中 + svg `max-w-full h-auto` —— 只要外层不再用 scale/overflow-hidden 裁切，
它本身就会按比例完整居中显示。

## 结论

裁切只来自 DiagramCard.tsx 的两处「cover/scale-fill」CSS，与后端 SVG、GraphRenderer 内部无关。
改这两处为 contain 逻辑即可，单文件搞定。
