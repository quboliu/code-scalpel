# 02 现状分析

## 文档信息

- Task ID: 202605241113-fu3-plate-yjs-collab
- 需求标题: FU3 前端 Markdown 编辑器接入 Yjs / Hocuspocus 协作客户端
- 日期: 2026-05-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx`
- editor 分发: `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx`
- Markdown 编辑器: `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
- 文件加载与保存: `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`
- 配置位置: `web/app/package.json`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/package.json` | 前端依赖声明 | 是 |
| `web/app/package-lock.json` | npm lockfile | 视 npm install 结果而定 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts` | 新增协作 hook | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx` | Markdown split/live/read 编辑体验 | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx` | 按文件类型分发编辑器 | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx` | Space 页面状态与 toolbar | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
SpaceShell
  -> useSpaceTree 读取目录树
  -> useSpaceFile(projectId, selectedPath) 读取内容并维护 draft
  -> SpaceEditorHost 按 fileKind 选择编辑器
  -> MarkdownEditor 通过 draft/setDraft 编辑
  -> useSpaceFile 自动保存或快捷键保存
```

### 2.2 关键调用说明

- `useSpaceFile` 通过 `contentQuery.data.content !== draft` 判断 dirty。
- Markdown split 模式使用 Monaco，live 模式使用 Plate，read 模式使用 MarkdownView。
- `MarkdownLiveBody` 用 `usePlateEditor({ plugins, components, value })` 初始化 Plate 内容，并在 Plate `onChange` 后延迟转换 Markdown 写回 draft。

## 3. 当前实现机制

### 3.1 功能行为

- Markdown 默认模式是 `split`。
- `SpaceToolbar` 已存在 Markdown mode switcher 和保存按钮。
- 当前没有协作开关、provider、awareness 或 peers 显示。

### 3.2 关键逻辑

- `SpaceShell` 计算 `fileKind = fileState.item?.file_kind ?? inferKindFromPath(selectedPath)`。
- `SpaceEditorHost` 只有 Markdown 分支会渲染 `MarkdownEditor`。
- `MarkdownEditor` 依赖 `draft` 与 `setDraft`，不直接保存文件。

### 3.3 已有保护/约束

- `MarkdownLiveBody` 通过 `key={path}` 在切换文件时 remount，避免旧内容残留。
- `useSpaceFile` 只对可编辑文本自动保存。
- 保存使用当前 revision id 做 base revision。

## 4. 已知问题

- `SpaceShell.tsx` 现有 `renderEditor` 片段缩进异常，但语法可读；本任务不做无关格式化。
- 本地 `node_modules` 中目前未发现 `@udecode/plate-yjs`、`@hocuspocus/provider`、`yjs` 或 `y-protocols`。
- 工作区已有上一个任务的脏文件，本任务需避免混入。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Space Markdown 编辑器。
- Space toolbar/shell 状态。
- npm 依赖管理。

### 5.2 相关接口

- `GET /api/v1/projects/:id/space/items/:itemId/collab-token`，前端目前未封装该接口。

### 5.3 相关配置

- `NEXT_PUBLIC_HOCUSPOCUS_URL`，当前代码未读取。

### 5.4 相关表结构 / 存储结构

- 本任务不涉及表结构或存储结构。

## 6. 上下游影响

### 6.1 上游依赖

- 后端 token endpoint 必须返回可传给 HocuspocusProvider 的 token。
- Hocuspocus WebSocket 服务需要可访问。

### 6.2 下游影响

- Markdown editor 新增可选协作状态 UI。
- 其他编辑器不应收到协作 props 或改变渲染行为。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少协作客户端入口。
- 主要缺口: npm 依赖、collab hook、Markdown editor 可选协作 UI、SpaceShell 开关和传参。
- 后续设计重点: 默认关闭、降级可编译、生命周期清理、保持 draft 保存链路不变。
