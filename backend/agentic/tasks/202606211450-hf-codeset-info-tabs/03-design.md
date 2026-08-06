# 方案设计

## 候选方案

### 方案 A：逐页轻量 className 调整

只改 Tailwind class，不引入 `hf/` 组件。优点是风险较低；缺点是不能满足复用 HF 设计系统的要求，页面一致性不足。

### 方案 B：复用 `hf/` 组件并局部抽取页面内小组件

保留现有数据和交互代码，改为 HF 风格容器、工具栏、表格、空态、骨架和 tag。必要时只在页面内部新增小型展示 helper，不修改共享组件。优点是符合要求且影响范围可控。

### 方案 C：重写为统一详情页框架

把五页抽成通用 tab 内容框架。优点是复用度高；缺点是改动大，容易误伤交互逻辑，不符合 presentation-only 的任务边界。

## 最终方案

采用方案 B。

## 实施切片

1. 基础对齐：在每个页面引入合适的 `hf/` 组件和中性视觉 token，保留现有 hooks、query key、handler。
2. Catalog：保留实体表格与关系详情交互，HF 化 GraphModuleNav 下的描述、类型 rail、搜索条、表格、分页、详情面板、错误/加载/空态；补中文/英文文案。
3. Lexicon：保留导出、scope、过滤、表格、分页和项目级展开；HF 化 PageHeader、segmented tabs、scope rail、筛选条、table、evidence links；补 locale 文案。
4. Insights：信息页完整 restyle summary cards、insight cards、cross-package table、cycle list、loading/error state。
5. Profile：去掉重复 breadcrumb；保留上传和 profile 切换；HF 化 PageHeader、profile chips、hotspot table、empty state；热度条改中性/语义色，避免金色主题。
6. Analysis：保留多面板交互和所有 query；HF 化左侧面板 rail、右侧内容 chrome、各面板卡片/表格/状态；不改业务计算。
7. 验证：不运行禁止命令；执行静态改动核对和 `git diff --check`（非 build/npm）检查空白错误。

## 变更点

- 只修改目标五个 TSX 文件。
- 不修改 `layout.tsx`、`_components.tsx`、`components/hf/*`、全局 CSS 或 API 文件。
- 页面内部可能新增小型展示 helper，例如 `SectionCard`、`DenseTable`、`PillButton`，均限定在目标文件内。

## 接口与数据结构

无接口、路由、数据库或 API 类型变更。

## 兼容性

- 保留现有 query key，避免缓存行为变化。
- 保留 DOM 中的 input/select/button/link 交互入口。
- 表格仍使用横向滚动和 truncate 处理长路径。

## 回滚方案

如审查发现视觉或交互异常，可只回滚目标五个页面的改动，不影响 shell 和其他页面。

## 验证方案

- 静态核对：确认五个目标页面仍包含原有 handler、query、mutation、按钮和表格列。
- 命令验证：运行 `git diff --check` 检查 patch 空白错误。
- 不执行：docker、npm、build、dev server、git commit。
