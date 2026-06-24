# 现状分析

## 当前实现

文件：`web/app/src/app/(dashboard)/doc-templates/[templateId]/page.tsx`

### 布局结构

- 外层 `div.space-y-5.p-6` 为页面容器，自然流式布局
- 文档模板（hasFramework=true）时使用 `grid lg:grid-cols-2` 两列布局，`minHeight: 500`
- 左列（模板框架）和右列（范文）各自是 `flex flex-col` 容器，内部 `flex-1 overflow-auto` 允许滚动
- 但因为外层没有固定高度约束，两列会随内容撑高，导致滚动发生在页面级别

### 模板框架

- 框架内容从 `versionsQuery.data.versions[0].theme_config.framework` 提取
- 当前仅做只读渲染（ReactMarkdown），没有编辑能力
- 保存存档时 `saveMutation` 已经会把 `framework` 写入 `theme_config`，但 framework 值来自原始数据，无法修改

### 保存机制

- `saveMutation` 已支持将 `framework` 保存到 `theme_config.framework`
- 只需让 framework 值可编辑即可利用现有保存流程

## 关键代码路径

- L100-104：`framework` 从 version 的 theme_config 中提取，存为 useMemo
- L250-284：hasFramework 两列布局
- L124-149：saveMutation，L133 行已保存 framework
