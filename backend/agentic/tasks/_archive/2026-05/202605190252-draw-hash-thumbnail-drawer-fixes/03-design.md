# 03 方案设计 — A/B/C 三 milestone

## 文档信息

- Task ID: 202605190252-draw-hash-thumbnail-drawer-fixes
- 日期: 2026-05-19

## A. /draw hash 协议实现

**目标**：URL `http://localhost:3000/draw#load-diagram=<uuid>` 在客户端解析 hash，
fetch 对应 diagram，原子设 engine + source。

实现位置：`DrawShell.tsx` 顶层 useEffect。

```tsx
useEffect(() => {
    const apply = () => {
        const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
        const id = params.get('load-diagram')
        if (!id) return
        api.diagramSets.get(id)
            .then((d) => {
                if (!d?.engine || !d?.source) { toast.error(...); return }
                loadProject(d.engine, d.source)
                toast.success(`已加载图集：${d.name}`)
                history.replaceState(null, '', window.location.pathname + window.location.search)
            })
            .catch((err) => toast.error(...))
    }
    apply()
    window.addEventListener('hashchange', apply)
    return () => window.removeEventListener('hashchange', apply)
}, [])
```

要点：
- 用 `URLSearchParams(hash)` 而非自己 split，支持未来扩 query
- 加载完清 hash，避免刷新重复加载（user 修改源码后刷新会被覆盖）
- 用 `loadProject`（原子 setEngine + setSource），避免「先 setEngineId → defaultSource 覆盖」竞态（hook 注释里说明过的设计意图）
- toast 反馈（成功/失败），让用户知道发生了什么

## B. DiagramCard grid 模式 fallback

**思路**：照搬 graph-templates TemplateList 的方案，**3 段优先级**：

```tsx
const canRender = !diagram.thumbnail
                  && RENDERABLE_ENGINES.has(diagram.engine)
                  && diagram.source.length > 0

{diagram.thumbnail
    ? <img src={diagram.thumbnail} />
    : canRender
        ? <GraphRenderer engine static scale-0.55 />
        : <div tint icon />}
```

`RENDERABLE_ENGINES = {mermaid, graphviz, d2, plantuml}` —— excalidraw / drawio 仍走占位。

视觉：固定 `aspect-[16/9]`（与现有占位一致），内部 `origin-top-left scale-[0.55]` + 宽高 182%，让 GraphRenderer 输出的 SVG/HTML 被均匀缩到卡片大小。

## C. DiagramDetailDrawer 右栏预览

**思路**：把右栏从「源码 pre + 字符计数」改成「实时预览 (h-44) + 源码 pre (max-h-48) + 字符计数」。

```tsx
{RENDERABLE_ENGINES.has(diagram.engine) && diagram.source.length > 0
    ? <div className="overflow-hidden rounded-md border bg-white">
        <GraphRenderer engine source static h-44 />
      </div>
    : <div className="h-44 dashed-border 提示「该引擎不支持内嵌预览」" />}
<pre>{source}</pre>
<div>{字符 / 行数}</div>
```

预览高度 h-44（约 176px）够看到大部分图的主结构；超出由 GraphRenderer 内部 overflow 处理。

## 验证

| Milestone | 浏览器步骤 | 期望 |
| --- | --- | --- |
| A | 打开 `/diagram-sets`，点任一卡片→点抽屉「在 Draw 中打开」 | 新标签 `/draw#load-diagram=<id>`，几秒后看到图加载、toast 成功 |
| B | `/diagram-sets` 列表 | 143 个 builtin 卡片，mermaid/graphviz/d2/plantuml 有真预览，drawio/excalidraw 仍占位 |
| C | `/diagram-sets` 列表→点任一可渲染引擎的 builtin 卡片 | 抽屉右栏顶部显示渲染图，下方源码 pre 可见 |

## 回滚

3 个 milestone 各自一个 commit，可独立 revert：

- A 回滚：删 useEffect 块。死链恢复但 /draw 仍能正常打开（hash 被浏览器自动忽略）
- B 回滚：DiagramCard 回到 thumbnail || tint 二分支。卡片回到占位
- C 回滚：抽屉右栏回到只有源码 pre。

不动 schema、不动 API、不动数据。
