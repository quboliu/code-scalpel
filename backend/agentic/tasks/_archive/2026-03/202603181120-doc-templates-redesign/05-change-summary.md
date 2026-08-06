# 修改说明

## 改了什么

文档模板列表页和详情页改造为与图表模板一致的交互逻辑。

## 改动文件

| 文件 | 说明 |
|------|------|
| `doc-templates/page.tsx` | 列表页改为 toggle 创建表单 + slug 预览 |
| `doc-templates/[templateId]/page.tsx` | 详情页完全重写为编辑器+预览+存档点风格 |

## 具体改动

### 列表页
- 创建按钮从条件 show/hide 改为 toggle 切换（ChevronUp/Plus 图标切换）
- 增加 slug 预览显示
- 表单布局改为 flex-wrap，与图表模板一致

### 详情页
- 移除旧的元数据编辑表单（summary、tags、status、visibility）
- 移除旧的复杂版本创建表单（system_prompt、instruction_prompt、content_schema 等）
- 新增顶部 header：返回按钮 + 模板名 + 引擎 Badge + 添加到 Codeset + 保存存档
- 新增左右分栏：Source 编辑器（暗色主题）+ Preview（markdown 用 pre 预览，mermaid 用 GraphRenderer）
- 新增参数面板（仅 mermaid 引擎显示）
- 新增时间线存档点（替代旧的 `<details>` 版本历史）
- 新增恢复历史版本功能

## 配置/接口变更
无。
