# 02 现状分析 — Draw V3 「我的图集」入口 + 另存为

## 文档信息

- Task ID: `202605180825-draw-diagram-sets-entry`
- 日期: 2026-05-18

## 一、后端 POST 接口（已就绪）

| 项 | 内容 |
| --- | --- |
| Route | `POST /api/v1/diagrams` |
| Handler | `pkg/api/diagramset/handler.go` 第 87 行 |
| Service | `pkg/api/diagramset/service.go` 第 140-158 行 |
| DTO | `pkg/api/diagramset/dto.go` 第 26-33 行 |
| 鉴权 | Bearer token（dashboard 路由通用约束）|

请求体 `CreateDiagramSetRequest`：

| 字段 | 必填 | 约束 |
| --- | --- | --- |
| `name` | ✅ | 1–255 字符 |
| `engine` | ✅ | enum: mermaid / plantuml / graphviz / d2 / excalidraw / drawio |
| `source` | ✅ | 图形源代码 |
| `description` | ❌ | ≤ 2000 字 |
| `thumbnail` | ❌ | ≤ 512 字 |
| `tags` | ❌ | string array |

服务端行为：

- 强制将 `sourceKind` 设为 `DiagramSourceUser`（用户无法指定）
- 创建后异步 `enqueueReindexBestEffort(row.ID)` 写入 embedding（依赖 `EMBEDDING_DIMENSIONS`）
- drawv3-smoke 已钉 `EMBEDDING_DIMENSIONS=1024`（compose commit f2b611f）+ SiliconFlow bge-m3

## 二、前端 hook 现状

`web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts`：

| 现有 export | 类型 | 说明 |
| --- | --- | --- |
| `useDiagramSets(filter)` | hook | GET 列表 + 分页 |
| `deleteDiagramSet(id)` | helper | DELETE |
| `updateDiagramSet(id, payload)` | helper | PATCH |
| `reindexDiagramSet(id)` | helper | POST /reindex |
| `authHeaders()` | util | 取 localStorage.token → `Authorization: Bearer ...` |

**缺失**：`createDiagramSet(payload)` 函数。本任务新增。

## 三、TopToolbar 现状

`web/app/src/app/(dashboard)/draw/components/layout/TopToolbar.tsx`：

- 左：☰ menu + 标题（可点编辑）+ 引擎 chip + ✏️
- 右 toolbar 区：📥 Export / `<>` Source / 💾 Save / 🕐 Version History / 🌙 主题
- props 已有 6 个 onXxxClick 钩子

**改动点**：第 92 行左右（菜单按钮后、标题前 OR 标题后、Pencil 后），插入「我的图集」`<Link>` 按钮。

为了不挤压 toolbar 区，放在**左侧 menu 后、标题前**，作为「页面级导航」更自然。

## 四、ExportMenu 现状

`web/app/src/app/(dashboard)/draw/components/ExportMenu.tsx`：

- 现下拉只有「下载到本地」3 项（SVG / PNG / PDF）
- props 已有 `{ adapter, source }` → 已能拿到 source；engine 通过 `adapter.id` 可知

**改动点**：

1. 下拉里加分组分隔线 + 第二组「保存到云端」标题 + 「另存为图集...」按钮
2. 点击「另存为图集...」打开新组件 `<SaveAsDialog>`（dialog 可放在 ExportMenu 内部以减少新文件）
3. dialog 调 `createDiagramSet` + 成功后 toast + close

## 五、DrawShell 数据传递链

| 数据 | 来源 | 传到 ExportMenu |
| --- | --- | --- |
| `engineId` | `useEngine()` (DrawShell 第 24-42 行) | 通过 `adapter.id` 暴露 |
| `adapter` | `ENGINE_REGISTRY[engineId]` | 直传 props |
| `source` | `useEngine` 内部 state | 直传 props |

CanvasArea 第 102 行 `<ExportMenu adapter={adapter} source={source} />`，本任务不需要新增数据链路。

## 六、/diagram-sets 路由确认

- `web/app/src/app/(dashboard)/diagram-sets/page.tsx` 已经存在 + 完整功能
- 父级 `(dashboard)/layout.tsx` 第 31-53 行有 `checkAuth()` + `isAuthenticated` guard，路由级鉴权已就绪
- 项目通用跳转：`next/link` 的 `<Link href="...">` 组件（codesets/[id]/page.tsx 第 75 行示范）

## 七、与本任务相关的 UI 组件可用性

| 组件 | 位置 | 用途 |
| --- | --- | --- |
| `Button` | `@/components/ui/button` | 通用按钮 |
| `Input` | `@/components/ui/input`（若不存在则用原生）| name / tags 输入 |
| `Textarea` | `@/components/ui/textarea`（若不存在则用原生）| description 输入 |
| Dialog 容器 | shadcn `Dialog` 或自定义 modal（项目暂无统一 Dialog；DiagramLibrary modal 是自定义实现）| 用自定义 fixed modal 复用 DiagramLibrary 的视觉风格 |

03-design 决定具体方案。
