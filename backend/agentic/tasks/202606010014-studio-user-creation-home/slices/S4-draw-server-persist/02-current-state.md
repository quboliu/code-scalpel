# 02 现状分析

## 文档信息

- Task ID: 202606010457-draw-server-draft-persistence
- 需求标题: Draw 服务端持久化草稿
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx`
- 引擎状态: `web/app/src/app/(dashboard)/workbench/draw/hooks/useEngine.ts`
- IndexedDB 项目状态: `web/app/src/app/(dashboard)/workbench/draw/hooks/useDrawProject.ts`
- IndexedDB 存储: `web/app/src/app/(dashboard)/workbench/draw/lib/persistence.ts`
- DiagramSet helper: `web/app/src/app/(dashboard)/workbench/draw/hooks/useDiagramSets.ts`
- 工具条: `web/app/src/app/(dashboard)/workbench/draw/components/layout/TopToolbar.tsx`
- 后端 DTO/service/test: `pkg/api/diagramset/`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `DrawShell.tsx` | Draw 页面组装、hash 加载、保存按钮 | 是 |
| `useDrawProject.ts` | 当前 IndexedDB 自动保存 hook | 否，保留但不再由 DrawShell 使用 |
| `useEngine.ts` | source/engine 真源与原子加载 | 否 |
| `useDiagramSets.ts` | DiagramSet create/update helper | 是 |
| `TopToolbar.tsx` | 顶栏按钮与标题显示 | 是 |
| `persistence.ts` | IndexedDB 项目与历史存储 | 否，保留 |
| `pkg/api/diagramset/dto.go` | PATCH 请求 DTO | 是 |
| `pkg/api/diagramset/service.go` | DiagramSet 更新逻辑 | 是 |
| `pkg/api/diagramset/service_test.go` | service 单测 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户编辑 / AIChat source_delta / 画布 onChange
  -> useEngine.setSource / handleCanvasChange
  -> DrawShell 把 source/engine 交给 useDrawProject
  -> useDrawProject 1s 防抖写 IndexedDB projects/history
```

旧深链:

```text
/workbench/draw#load-diagram=<id>
  -> DrawShell useEffect
  -> api.diagramSets.get(id)
  -> loadProject(engine, source)
  -> 清空 hash
  -> 不绑定 active server id
```

后端 PATCH:

```text
PATCH /diagrams/:id
  -> handler.ShouldBindJSON(UpdateDiagramSetRequest)
  -> Service.Update(owner-gated)
  -> 可更新 name/source/description/thumbnail/tags
```

### 2.2 关键调用说明

- `useEngine.loadProject(engine, source)` 已能原子切换 engine/source，适合深链加载。
- `useEngine.setEngine(next)` 会把 source 重置为新引擎 defaultSource。
- `AIChat` 在 final source delta 时调用 `onSourceChange(chunk)`，可自然进入自动保存链路。
- `DiagramDetailDrawer` 与 Studio 仍发 `#load-diagram=<id>`，需要兼容。

## 3. 当前实现机制

### 3.1 功能行为

- 新进入 Draw 默认展示当前引擎 defaultSource。
- 只有手动「另存为图集」会调用 `POST /diagrams`。
- 顶栏 Save 对 IndexedDB active project 生效；没有 active id 时弹「另存为」。
- `#load-diagram` 加载后会清空 hash，刷新无法恢复同一资产。

### 3.2 关键逻辑

- `useDrawProject` 启动时只列 IndexedDB projects，并不读取服务端。
- `useDrawProject` 自动保存依赖 `activeId`，新空白 Draw 没 active id。
- `updateDiagramSet` 前端 payload 类型不支持 `engine`。
- `UpdateDiagramSetRequest` 后端 DTO 不支持 `engine`。

### 3.3 已有保护/约束

- `Service.Update` 通过 `getMutableDiagramSet` 保证非 builtin 且 owner 才可更新。
- `Service.Get` 通过 visible scope 控制 owner 或已发布可见。
- `Create` 设置 `OwnerID`，`source_kind` 由服务端控制为 user。

## 4. 已知问题

- Draw 创作在 IndexedDB，Studio 看不到。
- 深链加载不绑定，后续编辑不会 PATCH 原 DiagramSet。
- engine 无法 PATCH，切引擎后服务端仍保留旧 engine。
- 当前用户创建 DiagramSet 的 `status` 需要明确为 draft，避免依赖模型默认 active。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- DrawShell 生命周期。
- DiagramSet CRUD helper。
- DiagramSet service owner-gated update。

### 5.2 相关接口

- `POST /diagrams`: 创建 user DiagramSet。
- `GET /diagrams/:id`: 深链加载和绑定。
- `PATCH /diagrams/:id`: 自动保存。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `diagram_sets`: `id/name/engine/source/source_kind/status/owner_id/published_version_no/updated_at`。
- IndexedDB `draw-v2`: 本任务保留但不作为 DrawShell 真源。

## 6. 上下游影响

### 6.1 上游依赖

- 用户登录态 JWT。
- Studio 卡片跳转 hash。
- AIChat final source delta。

### 6.2 下游影响

- Studio 能读取新创建的 user draft。
- DiagramSet 列表和详情继续使用同一后端数据。
- Thumbnail/indexer 仍由 DiagramSet create/update 的现有队列机制处理。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: DrawShell 缺服务端 active diagram 状态、缺懒创建、防抖 PATCH、深链绑定和保存状态；后端 PATCH 缺 engine。
- 后续设计重点: 用服务端草稿 hook 替代 IndexedDB 真源，保持懒创建和 owner-gated 更新边界。
