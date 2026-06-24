# 方案设计

## 文档信息

- Task ID: `202604021600-file-browser-ide-enhancements`
- 日期: 2026-04-02

## 总体方案

4 项增强功能均为纯前端改动，不引入新 npm 依赖。按顺序实施：Tab 右键菜单 → Tab 拖拽排序 → Symbol Outline → Go to Definition。

---

## 功能一：Tab 右键上下文菜单

### 实现方案

在 `tab-bar.tsx` 中新增 `TabContextMenu` 组件：

- 使用原生 `contextmenu` 事件拦截右键
- 渲染一个绝对定位的浮层菜单
- 点击菜单外区域或执行操作后自动关闭

### 菜单项

| 菜单项 | 英文 | 中文 | 操作 |
|--------|------|------|------|
| Close | Close | 关闭 | `closeTab(id)` |
| Close Others | Close Others | 关闭其他 | `closeOtherTabs(id)` |
| Close to the Right | Close to the Right | 关闭右侧 | `closeTabsToRight(id)` — 新增 |
| Close All | Close All | 关闭所有 | `closeAllTabs()` |
| Copy Path | Copy Path | 复制路径 | `navigator.clipboard.writeText(path)` |

### Store 变更

新增 `closeTabsToRight(id: string)` action。

### Props 变更

`TabBar` 新增 props：
- `onCloseOthers: (id: string) => void`
- `onCloseToRight: (id: string) => void`
- `onCloseAll: () => void`
- `locale: string`

---

## 功能二：Tab 拖拽排序

### 实现方案

使用 HTML5 原生 Drag & Drop API：

- `TabItem` 添加 `draggable` 属性
- `onDragStart` 记录拖拽的 tab id 到 dataTransfer
- `onDragOver` 计算鼠标位置确定插入点，显示视觉指示线
- `onDrop` 计算最终位置，调用 `reorderTabs` 更新顺序

### Store 变更

新增 `reorderTabs(fromId: string, toId: string)` action：
- 从 tabs 数组中移除 fromId 对应的 tab
- 插入到 toId 对应的位置

### 视觉反馈

- 拖拽中的 Tab 半透明（`opacity: 0.5`）
- 目标位置显示 2px 蓝色竖线指示插入点

---

## 功能三：Symbol Outline 面板

### 新增组件

`symbol-outline.tsx`：

```typescript
interface SymbolOutlineProps {
    projectId: string
    filePath: string | null
    locale: string
    onGoToLine: (line: number) => void
}
```

### 数据流

1. 当 `filePath` 变化时，调用 `api.graph.analysis.fileDeclarations(projectId, filePath)`
2. 返回的 `AnalysisEntity[]` 按 `kind` 分组：Function、Type、Variable、Constant、Interface 等
3. 每项显示：图标 + 名称 + 行号 + exported 标记
4. 点击项 → `onGoToLine(entity.start_line)` → Monaco `revealLineInCenter` + 行高亮

### 符号图标

根据 `kind` 使用不同的 lucide-react 图标和颜色：
- `Function` / `Method` → 紫色 Box 图标
- `Type` / `Struct` → 蓝色 Braces 图标
- `Interface` → 绿色 Circle 图标
- `Variable` / `Constant` → 橙色 Variable 图标
- 其他 → 灰色 Code 图标

### Activity Bar 变更

新增第三个入口：
- view: `'outline'`
- icon: `List` (lucide-react)
- labelEn: 'Outline'
- labelZh: '大纲'

### SidebarView 类型变更

```typescript
export type SidebarView = 'explorer' | 'search' | 'outline'
```

### Page 集成

在 Sidebar 区域新增 `sidebarView === 'outline'` 分支，渲染 `SymbolOutline` 组件。

---

## 功能四：Go to Definition

### 实现方案

在 Monaco Editor 中注册 `DefinitionProvider`：

1. `MonacoViewer` 新增 props：
   - `onGoToDefinition?: (entityId: string, file: string, line: number) => void`
   - `declarations?: AnalysisEntity[]` — 当前文件的声明列表

2. 在 `handleMount` 中通过 `monaco.languages.registerDefinitionProvider` 注册：
   - 当用户 Ctrl+Click 或 F12 时触发
   - 根据光标所在行和列，从 `declarations` 中匹配最近的符号
   - 如果匹配到且有 `file` + `start_line`，返回 definition location
   - Monaco 会自动跳转（但因为是跨文件，需要自定义行为）

3. 跨文件跳转实现：
   - 注册 `editor.onDidChangeModel` 不适用（只读模式）
   - 改用 `registerDefinitionProvider` 返回的 location 触发回调
   - 回调中调用 `onGoToDefinition(entityId, file, line)` → page 层处理打开新 Tab + 跳转行

### 简化方案（推荐）

由于 Monaco 的 DefinitionProvider 预期跳转到同文件内，跨文件跳转需 hack。

采用更实用的方案：
- 在 `SymbolOutline` 面板中，每个符号添加"跳转定义"入口
- 同时在 Monaco 右键菜单中添加 "Go to Definition" 自定义 action
- Action 根据光标行查找当前 declarations 中最近的符号
- 如果目标在同文件，直接跳转行
- 如果目标在其他文件，通过回调打开新 Tab

### Page 层处理

新增 `handleGoToDefinition` 回调：
- 接收 `(file: string, line: number)`
- 解析 file 路径（可能是绝对路径，需转为项目相对路径）
- 打开目标文件 Tab + URL 参数 `?path=xxx&line=yyy`

---

## 变更点清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `types.ts` | 修改 | SidebarView 新增 'outline' |
| `use-file-browser-store.ts` | 修改 | 新增 reorderTabs, closeTabsToRight |
| `tab-bar.tsx` | 修改 | 添加右键菜单 + 拖拽排序 |
| `symbol-outline.tsx` | 新增 | 符号大纲面板组件 |
| `activity-bar.tsx` | 修改 | 新增 Outline 入口 |
| `monaco-viewer.tsx` | 修改 | 添加 Go to Definition action |
| `index.ts` | 修改 | 导出新组件 |
| `page.tsx` | 修改 | 集成 Outline 面板 + Go to Definition 回调 |

## 兼容性影响

- 无 API 变更
- 无 URL 参数变更
- 无 npm 依赖新增

## 回滚方案

Git revert 即可回滚。纯前端改动。

## 验证方案

1. `npm run build` 构建通过
2. 手动测试各功能
