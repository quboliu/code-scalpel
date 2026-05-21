# 交付总结与闭环（豁免任务·调研）

## 文档信息

- Task ID: 202605210837-diagram-thumbnail-perf-analysis
- 日期: 2026-05-21
- 任务类型: 纯代码阅读与分析（不产生代码改动），按 CLAUDE.md「适用范围」豁免全流程，
  仅落盘本复盘文档

## 一、任务目标

调研 `/diagram-sets` 模块每张图集卡片的预览图渲染方式，定位用户体感问题——
「每次打开页面或滑动时，预览图都要经历一次『从空白到渲染』的加载过程」——
并给出业界标准的优化方案。

## 二、关键发现

### 渲染链路

预览图优先级定义在 `web/app/.../library/DiagramCard.tsx:131-181`，三级：

1. `diagram.thumbnail`（URL）→ 直接 `<img>`，最快
2. 客户端按需渲染 → `GraphRenderer`（`components/graph-renderer/index.tsx`）
3. 引擎彩色 tint + icon 占位

实际渲染管线（第二级）：

```
卡片进视口 → IntersectionObserver(threshold:0, 无 rootMargin) 触发 hasBeenSeen
  → GraphRenderer mount
  → useEffect 内 setTimeout(render, 300)        固定 300ms 防抖
  → mermaid: 动态 import('mermaid') + 主线程渲染
    graphviz: 动态 import('@viz-js/viz') WASM 实例化 + 主线程渲染
    d2 / plantuml: fetch POST /render/d2、/render/plantuml（每卡一次网络请求）
  → setSvg → dangerouslySetInnerHTML
```

### 根因（一手证据）

查询生产数据库 `codescalpel-postgres`：

```
diagram_sets 总数 143 | thumbnail 非空 0 | 可渲染引擎(mermaid/graphviz/d2/plantuml) 141
```

- **第一级 `<img>` 快路径是死代码**：`thumbnail` 列存在、`DiagramCard` 的
  `<img>` 分支存在，但 143 行无一填充，所有卡片全部掉进第二级实时渲染。
- **渲染结果无任何缓存**：`GraphRenderer` 的 SVG 仅存在组件 `svg` state，
  不落 localStorage / IndexedDB / HTTP 缓存 / 服务端。页面每次打开 → 141 张
  全部从零重渲染。
- **300ms 人为防抖**：该防抖为编辑器打字场景设计，对静态卡片预览是纯延迟。
- **IntersectionObserver 无 `rootMargin`**：卡片碰到视口边缘才开渲，无预热
  余量，滑动时必然先白后渲。
- d2 / plantuml 每张卡一个服务端请求，N 次网络往返。

## 三、结论与建议方案

业界标准做法：**预览缩略图不在浏览器实时计算，而是一次性预渲染为静态图片
产物，卡片只放 `<img loading="lazy">`**（Figma / Excalidraw / draw.io / Notion
等同类产品均如此）。按性价比分三层：

### 第一层（根治）：服务端预渲染 + 持久化缩略图

- 每张图渲染一次 → 产出 SVG（或转 WebP/PNG）→ URL 写入 `thumbnail` 字段。
- 触发点挂在已有设施：builtin seed、图集创建/更新、已有 reindex worker 任务。
- 落地后浏览器 HTTP 缓存接管，二次打开秒出、零渲染。
- 本仓库基础设施已就绪（`thumbnail` 列、`DiagramCard` 的 `<img>` 分支、worker
  队列 + reindex 流水线、d2/plantuml 服务端渲染容器），适配成本主要是
  mermaid/graphviz 需补 headless 渲染器。

### 第二层（纯前端过渡）：浏览器端缓存

- 以 `engine+source` hash 为 key，渲染结果存 IndexedDB，渲染前先查缓存。
- 效果：一个浏览器对同一张图只渲染一次，「每次打开重渲」消除。

### 第三层（打磨·纯前端）：去掉人为延迟

- 静态预览（`interactionMode==='static'`）跳过 300ms 防抖，立即渲染。
- IntersectionObserver 加 `rootMargin: '400px'` 预热下方卡片。
- 有缩略图后改用原生 `<img loading="lazy" decoding="async">`。

### 推荐路径

- 目标态：**第一层 + 第三层**（第一层占 80% 收益，落地后第二层无需再做）。
- 想零后端改动当天见效：先上**第二层 + 第三层**（纯前端）。

## 四、后续待办

- 本任务仅为调研，未改动任何代码。
- 若决定实施：第一层走 URL 方案不动表结构为 A 级；若改 `thumbnail` 列类型
  （`size:512` 装不下内联 SVG）为 P 级。需另立任务走完整 01→05 流程。
