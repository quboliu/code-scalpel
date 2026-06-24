# 02 现状盘点 — A/B/C 三个 bug 的代码位置

## 文档信息

- Task ID: 202605190252-draw-hash-thumbnail-drawer-fixes
- 日期: 2026-05-19

## A: /draw#load-diagram=:id 死链

- **发起端（一直存在）**：`web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx:145`
  ```tsx
  <a href={`/draw#load-diagram=${diagram.id}`} target="_blank">在 Draw 中打开 <ExternalLink /></a>
  ```
- **接收端（缺）**：`web/app/src/app/(dashboard)/draw/DrawShell.tsx` 没有任何 useEffect 解析 `window.location.hash`。
- **现有可用 API**：`useEngine().loadProject(engineId, source)` 原子设 engine + source（hook 注释 §F 行）
- **后端**：`GET /api/v1/diagrams/:id` 已存在（M2 阶段做过），返回 `{ engine, source, ... }` 即可

## B: DiagramCard grid 模式无缩略图

- **当前**：`web/app/src/app/(dashboard)/draw/components/library/DiagramCard.tsx:114-131`
  ```tsx
  {diagram.thumbnail ? (
    <img src={diagram.thumbnail} ... />
  ) : (
    <div className="bg-gradient-to-br ..."> {Icon ? <Icon /> : <span>{engine}</span>} </div>  // 占位
  )}
  ```
- **builtin 143 行 thumbnail 全 NULL** → 全部走占位 tint 分支
- **可复用**：`@/components/graph-renderer` 已支持 client-side 渲染 4 个引擎（mermaid/graphviz/d2/plantuml）+ `interactionMode="static"` 模式
- **excalidraw/drawio** 不在 GraphRenderer 覆盖范围（JSON 而非 DSL），保留占位

## C: DiagramDetailDrawer 无内嵌预览

- **当前**：`DiagramDetailDrawer.tsx:142-160` 右栏只有源码 pre + 字符计数 + 「在 Draw 中打开」链接
- **缺**：渲染图本体
- **可复用**：同 B 的 GraphRenderer 组件

## graph-templates 详情页参考（B/C 的视觉锚点）

`web/app/src/components/templates/template-list.tsx` 已经做过类似事——grid 卡片 thumbnail 区按引擎类型分支：

```tsx
{c ? (  // renderable + has source
    <div className="relative h-[140px] overflow-hidden">
        <div className="pointer-events-none h-full w-full origin-top-left scale-[0.55]">
            <S.ri engine={i} source={u} interactionMode="static" className="h-[260px] border-0 rounded-none" />
        </div>
        ...
    </div>
) : ...}
```

B 直接套这个模式，避免重新设计 UI。
