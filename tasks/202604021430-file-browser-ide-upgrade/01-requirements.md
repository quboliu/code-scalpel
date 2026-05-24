# 需求分析

## 文档信息

- Task ID: `202604021430-file-browser-ide-upgrade`
- 任务级别: A 级（常规任务）
- 日期: 2026-04-02

## 需求背景

当前文件浏览器是一个基础的文件查看器，使用 HTML `<table><pre>` 方案渲染代码，功能和体验与 VS Code 等现代 IDE 存在较大差距。用户要求从性能、功能、交互、视觉四个维度全面升级，使其在体验上接近 VS Code 级别的编辑器/IDE。

## 目标

1. **性能提升**: 解决文件树和代码显示的虚拟化缺失问题，大幅降低 DOM 节点数量
2. **功能增强**: 集成 Monaco Editor（语法高亮、代码折叠、minimap 等），多 Tab 标签页系统，全局搜索
3. **交互升级**: 键盘快捷键体系，Command Palette，右键菜单，Quick Open
4. **视觉优化**: Activity Bar，Status Bar，VS Code 风格文件图标，专业 IDE 布局

## 非目标

- 不实现文件编辑/保存功能（保持只读）
- 不实现完整的 LSP 集成
- 不改动后端 API
- 不改动图分析（AnalysisView）的核心功能逻辑

## 输入输出

- 输入: 现有 `files/page.tsx`（1279 行单文件组件）
- 输出: 拆分后的多组件架构，集成 Monaco Editor，VS Code 风格布局

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` — 主要改动文件
- `web/app/src/components/file-browser/` — 新增组件目录
- `web/app/package.json` — 新增依赖（monaco-editor, @monaco-editor/react, react-virtuoso）
- `web/app/src/lib/i18n.tsx` — 新增翻译键

## 约束条件

- 必须保持现有 API 调用兼容
- 必须保持 i18n（中英文）支持
- 必须保持图分析（Analysis）视图功能完整
- 改动后的体验在性能、功能、交互、视觉上必须全面优于当前版本

## 风险点

- Monaco Editor 包体积较大（~2MB），需 dynamic import
- 文件树虚拟化需将递归树结构转为扁平列表
- 多 Tab 系统需引入新的状态管理

## 验收标准

1. 10,000+ 文件的文件树可以流畅渲染和滚动
2. 50,000+ 行代码文件可以流畅查看
3. Monaco Editor 提供语法高亮、minimap、代码折叠
4. 多 Tab 标签页支持打开、关闭、切换
5. Command Palette (Ctrl+Shift+P) 和 Quick Open (Ctrl+P) 可用
6. 键盘快捷键：Ctrl+B 侧栏、Ctrl+W 关闭 Tab、Ctrl+Tab 切换 Tab
7. Activity Bar 和 Status Bar 提供 VS Code 风格布局
8. 文件图标按语言/类型区分显示
9. 所有现有功能（文件树、代码查看、图分析）保持完整
