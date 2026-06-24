# 方案设计

## 方案

直接参照 graph-templates 的代码，改造 doc-templates 的列表页和详情页。

### 列表页改动

- 创建按钮改为 toggle 风格（与 graph-templates 一致）
- 增加 slug 预览
- 引擎选项保持 markdown 和 mermaid

### 详情页改动

- 完全重写，参照 graph-templates 详情页结构
- 顶部：返回 + 模板名 + 引擎 Badge + 添加到 Codeset + 保存存档
- 中间：Source 编辑器 + 预览（markdown 引擎用格式化文本预览，mermaid 引擎用 GraphRenderer）
- 下方：参数面板（mermaid 引擎时显示）+ 时间线存档点
- 移除旧的元数据编辑表单和复杂版本创建表单

### 变更文件

| 文件 | 变更 |
|------|------|
| `doc-templates/page.tsx` | 重写列表页 |
| `doc-templates/[templateId]/page.tsx` | 完全重写详情页 |

### 回滚方案

Git revert。
