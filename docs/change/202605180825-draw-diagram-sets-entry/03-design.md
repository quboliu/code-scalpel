# 03 方案设计 — Draw V3 「我的图集」入口 + 另存为

## 文档信息

- Task ID: `202605180825-draw-diagram-sets-entry`
- 日期: 2026-05-18

## 一、候选方案对比

### 入口位置

| 方案 | 优点 | 缺点 | 决策 |
| --- | --- | --- | --- |
| A. TopToolbar **左侧** menu 后插 `<Link>` 按钮 | 与「页面级导航」语义匹配；不挤压右 toolbar 区 | 改动 TopToolbar header 区 | ✅ 采用 |
| B. TopToolbar **右侧** toolbar 区 | 视觉对齐用户 preview | 6 按钮已经偏满，再加显拥挤 | ❌ |
| C. 仪表盘 sidebar 加链接 | 解耦 /draw 视觉 | 不在 /draw 内，多一次跳跃 | ❌ |

### 「另存为图集」UI 形式

| 方案 | 优点 | 缺点 | 决策 |
| --- | --- | --- | --- |
| α. ExportMenu 下拉加分组 + 弹 dialog | 集中导出/保存语义；用户选项 | 下拉变长 | ✅ 采用（用户决策）|
| β. TopToolbar 加独立 Save-As 按钮 | 入口显眼 | 增加按钮挤 toolbar | ❌ |
| γ. Save 按钮加 split-button（保存 / 另存为）| 语义对 | Save 当前 disabled 逻辑复杂 | ❌ |

### Dialog 容器实现

| 方案 | 优点 | 缺点 | 决策 |
| --- | --- | --- | --- |
| i. 自定义 fixed modal（复用 DiagramLibrary 模式）| 与项目现有 modal 视觉一致；无新依赖 | 自写 backdrop / focus trap | ✅ 采用 |
| ii. 引入 shadcn `Dialog`（Radix Dialog）| 标准 a11y | 项目暂无该组件；需要 `npm i @radix-ui/react-dialog` 引入 | ❌ 范围外 |

## 二、最终方案

### 变更点清单

#### 新增文件

1. `web/app/src/app/(dashboard)/draw/components/SaveAsDialog.tsx`
   - 自定义 fixed modal
   - 字段：`name` (required) / `description` (optional) / `tags` (逗号分隔 → string[])
   - 提交：`onSave(payload)` 由父组件注入；内部不直接调 API（便于测试与解耦）
   - 状态：`{ saving, error, success }`
   - 视觉对齐 DiagramLibrary modal（rounded-xl、border/60、shadow-soft）

#### 修改文件

2. `web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts`
   - 新增 `export async function createDiagramSet(payload: CreateDiagramSetRequest): Promise<DiagramSetRow>`
   - 定义 `CreateDiagramSetRequest` 类型对齐后端 dto.go 第 26-33 行
   - 调用 `POST /api/v1/diagrams`，用现有 `authHeaders()`

3. `web/app/src/app/(dashboard)/draw/components/layout/TopToolbar.tsx`
   - import `Link from 'next/link'`、`FolderOpen` icon (lucide-react)
   - 在 ☰ menu 按钮后、标题块前，插入：
     ```tsx
     <Link
       href="/diagram-sets"
       aria-label="我的图集"
       className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
     >
       <FolderOpen size={15} />
       <span>我的图集</span>
     </Link>
     ```
   - 不需要新增 props

4. `web/app/src/app/(dashboard)/draw/components/ExportMenu.tsx`
   - import `SaveAsDialog`、`createDiagramSet`、`Save` icon、`adapter.id` 取 engine
   - 下拉 SVG/PNG/PDF 之后加一个 `<div className="my-1 h-px bg-border/60" />` 分隔
   - 加菜单项「另存为图集...」（icon: Save）→ 点击 setSaveAsOpen(true)
   - 渲染 `<SaveAsDialog open={saveAsOpen} onClose={...} engineId={adapter.id} source={source} onSave={createDiagramSet} />`
   - dialog 内部成功后调 onClose

### 接口/数据结构/配置变更

- ❌ 后端无变更
- ✅ 前端新增类型 `CreateDiagramSetRequest`（与后端 dto 一一对齐）
- ❌ 配置无变更
- ❌ 依赖无变更（只用 lucide-react 现有 icon + next/link）

### 兼容性影响

- 不破坏现有 ExportMenu 下载逻辑
- 不破坏 TopToolbar 现有 props（仅新增视觉元素）
- 后端接口已就绪，不会触发 500

## 三、回滚方案

单 commit 一键 `git revert`。如需精细回滚：

- 还原 TopToolbar：删 Link 段
- 还原 ExportMenu：删分隔 + 另存为项 + dialog 渲染
- 删除 SaveAsDialog.tsx
- 还原 useDiagramSets.ts：删 createDiagramSet 段

## 四、验证方案

1. `tsc --noEmit` 无新增错
2. frontend rebuild + 重启
3. **接口冒烟**：
   ```bash
   TOKEN=$(curl ... /auth/login ...)
   curl -X POST http://localhost:8280/api/v1/diagrams \
     -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"name":"manual-smoke","engine":"mermaid","source":"flowchart TD\nA-->B"}'
   # 期望 201 + body 含 id / sourceKind=user
   ```
4. **症状级**：扩展 `scripts/draw-v3-ui-smoke.mjs`（或新建 `scripts/draw-v3-saveas-smoke.mjs`）：
   - 跳转：点 TopToolbar「我的图集」按钮 → 断言 url 变 `/diagram-sets` + grid 可见
   - 另存为：回 /draw → 点 Export → 点「另存为图集...」→ 输入 name → 点保存 → 断言 dialog 关闭 + 接口返回 201
5. **回归**：原 31 项 smoke 全绿（按钮新增不应触发任何原有断言失败）

## 五、commit 拆分计划

单 commit：

```
feat(draw): 添加「我的图集」TopToolbar 入口 + ExportMenu 另存为图集 dialog

- TopToolbar 左侧加「我的图集」<Link href="/diagram-sets"> 按钮（FolderOpen icon）
- ExportMenu 下拉加「另存为图集...」选项 + SaveAsDialog（name 必填 / description / tags 可选）
- useDiagramSets 补 createDiagramSet helper + CreateDiagramSetRequest 类型
- 接口冒烟 + smoke 回归通过

task: 202605180825-draw-diagram-sets-entry
```
