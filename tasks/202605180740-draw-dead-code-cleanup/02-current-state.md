# 02 现状分析 — Draw V3 死代码清理

## 文档信息

- Task ID: `202605180740-draw-dead-code-cleanup`
- 日期: 2026-05-18

## 一、Draw 目录全貌

```
web/app/src/app/(dashboard)/draw/
├── DrawShell.tsx              [活] 顶层组件，两栏架构
├── components/
│   ├── canvas/                [活] Excalidraw / DrawIo / etc 渲染器
│   ├── chat/                  [活] AIChat 模块
│   ├── layout/
│   │   ├── CanvasArea.tsx     [活] 右栏主体
│   │   ├── ResizableShell.tsx [活] 两栏 Resizable 容器
│   │   ├── FloatingSourcePanel.tsx [活] Source 浮窗
│   │   ├── RightPanel.tsx     [活] 右栏（被 ResizableShell 引用）
│   │   ├── TopToolbar.tsx     [活] 顶栏
│   │   ├── LeftPanel.tsx      [死] 旧三栏左栏
│   │   └── CenterPanel.tsx    [死] 旧三栏中栏
│   ├── library/
│   │   ├── DiagramCard.tsx    [活] 被 DiagramLibrary modal + /diagram-sets 引用
│   │   ├── TagFilter.tsx      [活] 被 /diagram-sets 引用
│   │   └── DiagramLibraryPanel.tsx [死] 旧左栏内嵌的模板库面板
│   ├── CodeEditorPanel.tsx    [活] 被 FloatingSourcePanel 引用
│   ├── DiagramLibrary.tsx     [活] 模板库 modal
│   ├── EngineSelector.tsx     [活]
│   ├── ExportMenu.tsx         [活]
│   ├── PreviewPanel.tsx       [活]
│   └── ProjectSidebar.tsx     [死] 旧左栏的项目列表
├── hooks/                     [活] useDiagramSets 等
└── lib/                       [活] engines/, templates.ts 等
```

## 二、死代码精确清单

| 文件 | 行数 | 死因 |
| --- | --- | --- |
| `components/layout/LeftPanel.tsx` | 62 | DrawShell 不再引用；旧三栏 → 两栏架构变更 |
| `components/layout/CenterPanel.tsx` | 140 | 同上；功能由新 `CanvasArea` + `FloatingSourcePanel` 取代 |
| `components/ProjectSidebar.tsx` | 122 | 仅被 LeftPanel 引用（自身死代码）|
| `components/library/DiagramLibraryPanel.tsx` | 123 | 仅被 LeftPanel 引用；模板库职能由新 modal `DiagramLibrary.tsx` 取代 |
| **总计** | **447 行** | |

## 三、grep 引用核验

执行：

```bash
cd web/app && grep -rln "LeftPanel\|CenterPanel\|ProjectSidebar\|DiagramLibraryPanel" src/
```

命中 6 行（路径相对 web/app/src/）：

| 命中文件 | 命中类型 |
| --- | --- |
| `app/(dashboard)/diagram-sets/page.tsx:24` | 注释（"与 /draw 左栏 DiagramLibraryPanel 的差别"）|
| `app/(dashboard)/draw/components/ProjectSidebar.tsx` | 自定义符号定义 |
| `app/(dashboard)/draw/components/layout/LeftPanel.tsx` | 自定义符号定义 + 引用 ProjectSidebar/DiagramLibraryPanel |
| `app/(dashboard)/draw/components/layout/CenterPanel.tsx` | 自定义符号定义 |
| `app/(dashboard)/draw/components/library/DiagramCard.tsx:30` | 注释（"管理页 (grid 模式) + 左栏 DiagramLibraryPanel (compact 行模式)"）|
| `app/(dashboard)/draw/components/library/DiagramLibraryPanel.tsx` | 自定义符号定义 |

**结论**：除去 4 死文件自身和 2 处注释，没有任何活代码 import 这 4 个 module。

## 四、注释残骸清理对象

| 文件:行 | 当前内容 | 处理 |
| --- | --- | --- |
| `diagram-sets/page.tsx:24` | `* 与 /draw 左栏 DiagramLibraryPanel 的差别：` | 改为 `* 与 /draw 内 DiagramLibrary modal 的差别：` |
| `draw/components/library/DiagramCard.tsx:30` | `/** DiagramCard —— /diagram-sets 管理页 (grid 模式) + 左栏 DiagramLibraryPanel (compact 行模式)。` | 改为 `/** DiagramCard —— /diagram-sets 管理页 (grid 模式) + DiagramLibrary modal (compact 行模式)。` |

## 五、不在本任务范围的「半死」候选

如下文件实际仍被活代码引用，不属于本任务删除范围：

- `components/ProjectSidebar.tsx` 之外的 sidebar 命名文件：实际不存在，所以无歧义
- `hooks/useDiagramSets.ts`：被 `/diagram-sets/page.tsx` 引用 → 活
- `lib/templates.ts`：被 DiagramLibrary modal 引用 → 活

如有其它疑似废弃文件，建议留独立 chore 任务后续审计（例如 unimported / knip 工具引入）。

## 六、调用链确认

DrawShell 活代码可达图（深度优先简化版）：

```
DrawShell
├── TopToolbar
├── ResizableShell
│   ├── (left) AIChat 模块（chat/*）
│   └── (right) RightPanel → CanvasArea → (canvas/* 6 引擎渲染器)
├── FloatingSourcePanel → CodeEditorPanel
├── DiagramLibrary (modal) → DiagramCard + TagFilter
├── EngineSelector
├── ExportMenu
└── PreviewPanel
```

4 死文件不在此可达图中。
