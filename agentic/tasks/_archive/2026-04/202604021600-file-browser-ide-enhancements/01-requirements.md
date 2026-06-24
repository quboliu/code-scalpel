# 需求分析

## 文档信息

- Task ID: `202604021600-file-browser-ide-enhancements`
- 任务级别: A 级（常规任务）
- 日期: 2026-04-02

## 需求背景

上一轮（`202604021430-file-browser-ide-upgrade`）已完成 VS Code 风格 IDE 的核心框架：Monaco Editor、虚拟化文件树、多 Tab、Activity Bar、Status Bar、Command Palette、键盘快捷键。交付文档中明确列出了 6 项后续待办，本轮从中选取 4 项优先推进。

## 目标

1. **Tab 右键上下文菜单** — 右键 Tab 弹出菜单：关闭、关闭其他、关闭所有、关闭右侧、复制路径
2. **Tab 拖拽排序** — 拖拽 Tab 调整顺序，Zustand store 同步更新
3. **Symbol Outline 面板** — 新增 Activity Bar 入口，调用 `fileDeclarations` API 展示当前文件的符号大纲（函数、类型、变量等），点击跳转到对应行
4. **Go to Definition** — 在 Monaco Editor 中集成跳转定义功能，利用 `entityDetail` + `fileDeclarations` API，点击符号跳转到定义位置

## 非目标

- 不实现跨文件全文搜索（需后端新增 API）
- 不实现 Split View 分屏
- 不实现 LSP 集成
- 不修改后端 API

## 影响范围

- `web/app/src/components/file-browser/tab-bar.tsx` — 添加右键菜单和拖拽
- `web/app/src/components/file-browser/use-file-browser-store.ts` — 添加 reorderTabs action
- `web/app/src/components/file-browser/activity-bar.tsx` — 新增 Outline 入口
- `web/app/src/components/file-browser/types.ts` — 新增 SidebarView 'outline' 或扩展类型
- `web/app/src/components/file-browser/symbol-outline.tsx` — 新增组件
- `web/app/src/components/file-browser/monaco-viewer.tsx` — 集成 Go to Definition
- `web/app/src/components/file-browser/index.ts` — 导出新组件
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` — 集成新组件

## 约束条件

- 纯前端改动，不涉及后端
- 保持 i18n（中英文）支持
- 保持现有键盘快捷键体系不变
- Tab 右键菜单和拖拽不引入新的 npm 依赖（原生 HTML5 Drag & Drop）

## 风险点

- HTML5 Drag & Drop 在不同浏览器上行为有差异，需处理 dragover 视觉反馈
- `fileDeclarations` API 返回的 `file` 字段可能是绝对路径，需与前端文件树路径对齐
- Go to Definition 需在 Monaco 注册 DefinitionProvider，只读模式下是否支持需验证

## 验收标准

1. 右键 Tab 弹出菜单，各操作（关闭、关闭其他、关闭所有、关闭右侧、复制路径）正常工作
2. 拖拽 Tab 可调整顺序，松开后顺序持久化到 store
3. Activity Bar 新增 Outline 图标，点击后侧栏显示当前文件的符号列表
4. 符号列表按类型分组（函数、类型、变量等），每项显示名称、类型、行号
5. 点击符号项跳转到 Monaco Editor 对应行
6. Monaco Editor 中 Ctrl+Click 或 F12 触发 Go to Definition，跳转到目标文件和行
7. `npm run build` 构建通过
