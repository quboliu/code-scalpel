# 方案设计

## 文档信息

- Task ID: `202604021430-file-browser-ide-upgrade`
- 日期: 2026-04-02

## 总体方案

将现有 1279 行的单文件组件重构为模块化的 VS Code 风格 IDE 架构，分 4 个阶段递进实施。每个阶段独立可验证，不影响已有功能。

---

## 阶段一：组件拆分 + Monaco Editor 集成 + 代码虚拟化

### 1.1 组件架构拆分

将 `files/page.tsx` 拆分为以下组件结构：

```
web/app/src/components/file-browser/
├── index.ts                    # 统一导出
├── types.ts                    # 共享类型定义
├── constants.ts                # NODE_STYLES, EDGE_STYLES 等共享常量
├── utils.ts                    # 工具函数
├── file-icon.tsx               # 文件类型图标组件
├── file-tree.tsx               # 文件树（含虚拟化）
├── file-tree-item.tsx          # 文件树节点（React.memo 包裹）
├── monaco-viewer.tsx           # Monaco Editor 只读查看器
├── tab-bar.tsx                 # 多 Tab 标签页
├── activity-bar.tsx            # 左侧活动栏
├── status-bar.tsx              # 底部状态栏
├── command-palette.tsx         # 命令面板
├── breadcrumb-nav.tsx          # 面包屑导航
├── analysis-view.tsx           # 图分析视图（从原文件迁移）
├── file-graph-view.tsx         # 图谱渲染（从原文件迁移）
├── node-table.tsx              # 节点表格（从原文件迁移）
├── edge-table.tsx              # 边表格（从原文件迁移）
└── use-file-browser-store.ts   # Zustand store 管理 Tab/面板状态
```

### 1.2 Monaco Editor 集成

**新增依赖**: `@monaco-editor/react`（自带 monaco-editor 按需加载）

**实现方案**:
- 使用 `next/dynamic` 动态加载 Monaco 组件，SSR 禁用
- 只读模式 (`readOnly: true`)
- 根据文件扩展名自动检测语言（.go → go, .ts → typescript, .py → python 等）
- 启用特性：minimap、代码折叠、行号、bracket matching、word wrap 可选
- 支持明暗主题切换（复用现有 codeTheme 状态）
- 行高亮：通过 Monaco decorations API 实现 targetLine 高亮

**替代方案对比**:
| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| Monaco Editor | 功能完整，VS Code 同源，自带虚拟化 | 包体积大(~2MB) | ✅ 选用，dynamic import 解决体积问题 |
| CodeMirror 6 | 轻量，扩展性好 | 需手动集成很多功能 | ❌ 开发成本高 |
| Shiki + 自定义 | 最轻量 | 无编辑器交互能力 | ❌ 不满足 IDE 需求 |

### 1.3 代码显示虚拟化

集成 Monaco Editor 后，代码虚拟化**自动解决** — Monaco 内部使用虚拟化渲染引擎，仅渲染可视区域行。

---

## 阶段二：文件树虚拟化 + 多 Tab 系统 + 文件图标

### 2.1 文件树虚拟化

**新增依赖**: `react-virtuoso`

**实现方案**:
- 将递归树结构扁平化为 `{ node, depth, isExpanded }[]` 平坦列表
- 使用 `react-virtuoso` 的 `Virtuoso` 组件渲染
- 每个树节点通过 `React.memo` 包裹的 `FileTreeItem` 组件渲染
- 展开/折叠操作更新扁平列表而非递归重渲染
- 保留现有搜索过滤和图谱过滤功能

**预期效果**: 10 万文件只渲染可视区域约 30-50 个 DOM 节点

### 2.2 多 Tab 标签页系统

**状态管理**: 使用 Zustand store (`use-file-browser-store.ts`)

```typescript
interface FileBrowserStore {
  tabs: Tab[]           // 已打开的标签页列表
  activeTabId: string   // 当前活跃标签页 ID
  previewTabId: string | null  // 预览模式标签页（单击文件树打开预览，双击固定）
  openTab: (path: string) => void
  closeTab: (id: string) => void
  setActiveTab: (id: string) => void
  closeOtherTabs: (id: string) => void
  closeAllTabs: () => void
}
```

**交互行为**:
- 单击文件树 → 打开预览 Tab（标题斜体，再打开其他文件会替换此 Tab）
- 双击文件树 / 双击预览 Tab → 固定 Tab（标题正体）
- Tab 右键菜单：关闭、关闭其他、关闭所有、复制路径
- Tab 可拖拽排序（后续迭代）
- 关闭按钮 hover 时显示 × 图标
- 与 URL searchParams 同步（activeTab 的 path 写入 URL）

### 2.3 文件类型图标

**实现方案**: 创建 `file-icon.tsx` 组件，根据文件名/扩展名返回对应的图标和颜色

支持的类型图标映射（使用 lucide-react 图标 + 自定义颜色）：
- `.go` → Go 蓝绿色
- `.ts/.tsx` → TypeScript 蓝色
- `.js/.jsx` → JavaScript 黄色
- `.py` → Python 蓝色
- `.java` → Java 橙色
- `.rs` → Rust 棕色
- `.md` → Markdown 绿色
- `.json` → JSON 黄色
- `.yaml/.yml` → YAML 紫色
- `.css/.scss` → CSS 粉色
- `.html` → HTML 橙色
- `.sh` → Shell 绿色
- `.sql` → SQL 蓝色
- `.proto` → Protocol Buffers 灰色
- `.Dockerfile` / `Makefile` → 特殊文件图标
- 文件夹 → 保持现有 FolderOpen/Folder 图标

---

## 阶段三：Activity Bar + Status Bar + 键盘快捷键

### 3.1 Activity Bar（左侧活动栏）

**布局**: 最左侧 48px 宽的垂直图标栏

**图标项**:
1. 📁 文件资源管理器（默认激活，显示文件树侧栏）
2. 🔍 搜索（显示全局搜索面板）
3. 📊 图分析（切换到图分析视图）

**行为**: 点击图标切换左侧面板内容；再次点击同一图标折叠/展开侧栏

### 3.2 Status Bar（底部状态栏）

**布局**: 底部 22px 高的信息栏，VS Code 风格蓝色背景

**显示内容**（左到右）:
- 左侧：当前分支/项目信息
- 中部：光标位置（行:列，来自 Monaco onCursorPositionChange）
- 右侧：文件语言、编码(UTF-8)、缩进信息、文件大小

### 3.3 键盘快捷键体系

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Shift+P` | 打开 Command Palette |
| `Ctrl+P` | Quick Open（模糊搜索文件） |
| `Ctrl+B` | 切换侧栏显示/隐藏 |
| `Ctrl+W` | 关闭当前 Tab |
| `Ctrl+Tab` | 切换到下一个 Tab |
| `Ctrl+Shift+Tab` | 切换到上一个 Tab |
| `Ctrl+G` | 跳转到行号 |
| `Ctrl+\` | 未来预留：分屏 |

**实现**: 在 FileBrowserPage 根组件注册全局 keydown 事件监听

### 3.4 Command Palette

**实现方案**: 基于 Radix Dialog 的模态搜索框

**命令列表**:
- 文件操作：打开文件(Quick Open)、关闭当前 Tab、关闭所有 Tab
- 视图操作：切换侧栏、切换主题(亮/暗)、切换 minimap
- 导航操作：跳转到行号、切换到代码/分析视图

**搜索**: 模糊匹配命令名称（中英文均支持搜索）

---

## 阶段四：性能优化收尾

### 4.1 Memoization 补全

- 所有子组件包裹 `React.memo`
- 事件处理函数使用 `useCallback`
- 计算值使用 `useMemo`

### 4.2 React Query 优化

```typescript
// 文件树: 稳定数据，较长缓存
useQuery({ queryKey: ['file-tree', projectId], staleTime: 10 * 60 * 1000 })

// 文件内容: 中等缓存
useQuery({ queryKey: ['file-content', ...], staleTime: 5 * 60 * 1000 })

// 图谱数据: 中等缓存
useQuery({ queryKey: ['file-graph', ...], staleTime: 5 * 60 * 1000 })
```

### 4.3 Bundle 优化

- Monaco Editor: `next/dynamic` + `ssr: false`
- AnalysisView: `next/dynamic` 按需加载
- G6 保持现有动态 import 方式

---

## 整体布局设计

```
┌──────────────────────────────────────────────────────────┐
│  [Activity Bar]  │  [Sidebar]  │  [Tab Bar]              │
│  48px            │  280px      │  ─────────────────────  │
│                  │             │  [Breadcrumb]           │
│  📁 Explorer     │  Search/    │  ─────────────────────  │
│  🔍 Search       │  FileTree   │                         │
│  📊 Graph        │             │  [Monaco Editor /       │
│                  │             │   Analysis View]        │
│                  │             │                         │
│                  │             │                         │
├──────────────────┴─────────────┴─────────────────────────┤
│  [Status Bar] 22px: branch | Ln 42, Col 18 | Go | UTF-8 │
└──────────────────────────────────────────────────────────┘
```

---

## 变更点清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `web/app/package.json` | 修改 | 新增 @monaco-editor/react, react-virtuoso |
| `web/app/src/components/file-browser/*.tsx` | 新增 | 拆分的组件文件 |
| `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` | 重写 | 简化为组件组装层 |
| `web/app/src/lib/i18n.tsx` | 修改 | 新增翻译键 |

## 兼容性影响

- URL 参数协议不变：`?path=xxx&line=yyy` 继续可用
- API 调用不变
- i18n 现有键不变，仅新增

## 回滚方案

- Git revert 即可回到旧版
- 所有改动在前端层面，无后端/数据库变更

## 验证方案

1. `npm run build` 构建通过
2. 手动测试：文件树浏览、文件内容查看、语法高亮、Tab 操作、键盘快捷键、图分析视图
3. 性能对比：大文件(1万行+)和大文件树(1000+文件)的渲染流畅度
