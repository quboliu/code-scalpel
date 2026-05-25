# 需求分析：Codeset 首页 Profile Card 共享 Space 边距偏好

- Task ID: 202605242355-profile-card-share-padding
- 日期: 2026-05-24
- 等级: S 级（新建 hook + 单文件改动）

## 背景

`/codesets/<id>` 详情页有 ProfileCardReader 显示 markdown，但它在另一个页面、不在 SpaceShell 树内，没接收到 `--space-editor-pad-x` CSS variable，永远是 `p-5` (20px) 固定 padding。用户希望 Space 内调整的边距也在 Profile Card 生效。

## 目标

ProfileCardReader 读同一个 localStorage key `space.editor.padding-x`，应用到 markdown 渲染容器；Space 改后切到 Profile Card 自动同步（mount 时重读）；多 tab 间通过 `storage` event 同步。

## 非目标

- 不在 Profile Card 加边距控件（用户明确：完全共享 Space 偏好，无独立入口）
- 不动 SpaceShell 已工作的代码

## 变更点

1. 新建 `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-stored-padding.ts` —— 复用的 read-only hook（mount 读 localStorage + 监听 storage event）
2. `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`：ProfileCardReader 调用 hook + 给 MarkdownView 传 `bodyStyle` + 加 `things-fullwidth`

## 验收

- 浏览器在 Space 把边距调到 200，切到 `/codesets/<id>`，Profile Card markdown 应有 200px 单侧 padding
- localStorage 没值时 Profile Card 默认 160px（与 SpaceShell 一致）
