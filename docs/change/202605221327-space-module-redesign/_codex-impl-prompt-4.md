# 实施任务（续 3）：Space 前端结构骨架

本轮**只**创建以下 7 个组件文件，**禁止再读 `03-design.md`** —— 本 prompt 已自包含全部必要信息。请尽量不要 grep/搜索代码库，直接按下文写。

## 铁律

1. 不切分支、不碰 main、不 `git push`、**不 `git commit`**。
2. **不修改 `draw` 模块**任何文件、不修改 `MarkdownView`、不修改 `_hooks`/`_lib`/`_components/outline`/`_components/states`。
3. 只创建本轮列出的 7 个新文件。

## 要创建的文件（路径与职责）

全部位于 `web/app/src/app/(dashboard)/codesets/[id]/space/_components/`。

### 1. `SpaceShell.tsx`
- 三栏布局（左 240px 文件树 + 中弹性工作区 + 右 240px 大纲，右栏默认收起）。
- 用现有 `useSpaceTree()`、`useSpaceTabs()`、`useSpaceFile()`。
- 入参 `{ projectId: string }`。
- 渲染：`<SpaceSidebar>` + `<SpaceTabs/SpaceToolbar/SpaceEditorHost>` + `<SpaceOutline>`。
- 选中文件状态由 `useSpaceTabs` 管理，活动标签内容由 `useSpaceFile(projectId, activePath)` 加载。
- 树为空时主区显示 `<SpaceEmptyState />`；加载中 `<SpaceLoadingState />`；出错 `<SpaceErrorState message={err.message} onRetry={...} />`。

### 2. `sidebar/SpaceSidebar.tsx`
- 容器：标题「Space」+ 三个图标按钮（上传 `<Upload>`、新建文件 `<Plus>`、新建目录 `<FolderPlus>`）+ 滚动区。
- 入参：`{ projectId, treeData, selectedPath, onSelect, onCreateFile, onMkdir, onUpload, onRename, onDelete, busy?: boolean }`。
- 滚动区渲染 `<SpaceTree>`。
- 上传：隐藏 `<input type="file">`，accept 含 `.md,.markdown,.csv,.dot,.gv,.svg,.png,.jpg,.jpeg,.drawio,.excalidraw,.d2`。

### 3. `sidebar/SpaceTree.tsx`
- 递归渲染整棵 `SpaceNode` 树。
- 维护展开/收起状态（首次全展开）。
- 入参：`{ root, selectedPath, onSelect, onContextMenu }`（context menu 由 SpaceTreeNode 自处理）。

### 4. `sidebar/SpaceTreeNode.tsx`
- 单个节点：缩进 + 折叠箭头（仅目录）+ 文件图标（用 `lucide-react` 的 `Folder/FileText/Table2/FileImage/PencilRuler`，按 `file_kind` 映射）+ 名称。
- 内联重命名：state `editing: boolean`，按 F2 或右键「重命名」进入；输入框带紫边，回车提交、Esc 取消，调用 `props.onRename(node.path, newPath)`。
- 右键菜单（用 `@radix-ui/react-dropdown-menu` 或简易 `Popover`；项目已有 shadcn 的 `dropdown-menu`，**直接 import 自 `@/components/ui/dropdown-menu`**）：重命名 / 删除 / 在此目录新建文件 / 在此目录新建目录。
- 删除：二次确认（项目无 alert-dialog 组件，用 `window.confirm` 即可）；调用 `props.onDelete(node.path)`。

### 5. `workspace/SpaceTabs.tsx`
- 多标签条：用 `useSpaceTabs` 暴露的 `tabs/active/open/close/setActive`。
- 标签：图标（按 file_kind 映射）+ 名称 + 关闭按钮；活动标签底部 2px 紫色高亮线。
- 入参：`{ tabsState }`（直接传 `useSpaceTabs()` 返回值，由 SpaceShell 注入）。

### 6. `workspace/SpaceToolbar.tsx`
- 子工具栏：左面包屑（用 path 切分）+ 中模式切换（仅 markdown 显示「双栏/Live/阅读」三段切换，仅 csv 显示「文本/表格」）+ 右操作组（保存状态徽标 + 大纲开关）。
- 入参：`{ path, fileKind, dirty, saving, mode, onModeChange, outlineOpen, onToggleOutline }`。
- 模式枚举：`type MarkdownMode = 'split' | 'live' | 'read'`，`type CsvMode = 'text' | 'grid'`。

### 7. `workspace/SpaceEditorHost.tsx`
- 按 `fileKind` 路由到具体编辑器（本轮先**留占位**：每个分支返回 `<div className="p-6 text-muted-foreground">编辑器 X 即将上线</div>`）。
- 入参：`{ projectId, path, fileKind, fileState }`（`fileState` 是 `useSpaceFile` 返回值）。
- 编辑器实际实现下一轮 prompt 写。

## 可用导入清单（直接用、不要 grep）

```ts
// 现有 _hooks
import { useSpaceTree } from '../../_hooks/use-space-tree'    // 返回 { tree, isLoading, error }，tree: SpaceTreeResponse | undefined
import { useSpaceTabs } from '../../_hooks/use-space-tabs'    // 返回 { tabs, active, open, close, setActive }
import { useSpaceFile } from '../../_hooks/use-space-file'    // 入参 (projectId, path)，返回 { content, item, revision, isLoading, error, save, dirty, draft, setDraft }

// 现有 _lib
import { SpaceFileKind, spaceKindDisplay, editableTextKinds, isSpaceDiagramKind } from '../../_lib/file-kind'

// 现有 _components
import { SpaceLoadingState, SpaceErrorState, SpaceEmptyState } from '../states/space-states'
import { SpaceOutline } from '../outline/space-outline'

// API
import { api, type SpaceNode } from '@/lib/api'
// 鉴权后的 mutation 可用：
//   api.space.createItem(projectId, { path, item_type, content, visibility, change_summary })
//   api.space.mkdir(projectId, path)
//   api.space.upload(projectId, file)
//   api.space.delete(projectId, path, expectedRevisionId?)
//   api.space.rename(projectId, fromPath, toPath, expectedRevisionId?)

// 基础 UI（shadcn 风）
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'  // 用于内联重命名输入
import {
    DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem
} from '@/components/ui/dropdown-menu'

// 图标
import { ChevronDown, ChevronRight, Folder, FolderPlus, FileText, Table2, FileImage, PencilRuler, Plus, Upload, X } from 'lucide-react'

// React Query
import { useQueryClient, useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

// 工具
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'  // 可选，文案落英文亦可
```

## 视觉与样式

- Tailwind + 现有 shadcn token：`bg-background` / `bg-muted` / `border-border` / `text-foreground` / `text-muted-foreground` / `text-primary`。
- 选中态：`bg-muted text-foreground`，左侧 2px 紫色竖条 `border-l-2 border-primary`。
- 未保存：标签右侧黄色小圆点。
- 内联重命名输入框：`border-2 border-primary focus-visible:ring-0`。

## 收尾

- 7 个文件创建完，跑 `cd web/app && npx tsc --noEmit`，确保零错误。
- 出错就修，不要绕。
- 最后一句话总结：「7 个文件已创建，tsc 通过/未通过；编辑器主体留待下一轮 prompt」。

**不要**：读 `03-design.md`、改 `draw` 模块、改 `_hooks`/`_lib`、写编辑器主体逻辑、`git commit`。
