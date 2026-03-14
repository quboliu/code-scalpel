# 现状分析

## 文件浏览器当前实现

### 页面结构
- 位置：`web/app/src/app/(dashboard)/projects/[id]/files/page.tsx`
- 布局：双面板（左侧文件树 300px + 右侧内容面板）
- 内容面板：显示文件源码，逐行渲染，支持行号定位和高亮

### API 接口
- `GET /projects/{id}/files/tree` → 文件树结构
- `GET /projects/{id}/files/content?path=xxx` → 文件内容

### 关键状态
- `selectedPath` — 当前选中的文件路径（URL 参数）
- `expanded` — 已展开的目录集合
- `filter` — 搜索过滤文本
- `codeTheme` — 代码主题（dark/light）

## Neo4j 实体与文件的关系

### 实体存储
- 每个实体节点都有 `file` 属性（文件路径），以及 `start_line`、`end_line`
- 标签结构：`[:Entity:Function]`、`[:Entity:Struct]` 等（双标签）
- `file` 属性可能包含 `:` 分隔符（Go 源码路径特殊格式）

### 关系类型
| 关系 | 说明 | 常见场景 |
|------|------|---------|
| CALLS | 函数调用 | Function→Function |
| CONTAINS | 包含 | Package→File, File→Class |
| DEFINES | 定义 | Struct→Method |
| IMPORTS | 导入 | Package→Package |
| IMPLEMENTS | 实现 | Struct→Interface |
| EXTENDS | 继承 | Class→Class |
| EMBEDS | 嵌入 | Struct→Struct (Go) |
| REFERENCES | 引用 | 通用引用 |
| RETURNS | 返回类型 | Function→Type |
| ACCEPTS | 参数类型 | Function→Type |
| READS | 读取 | Function→Variable |
| WRITES | 写入 | Function→Variable |

### 已有的文件相关查询
- `readFileDrilldown()` — 按文件查询 CALLS 关系的出入方向，已处理 `:` 分隔符
- `hotFilesQuery` — 按文件聚合实体数量和调用指标
- `GetCatalogEntities()` — 可按类型查询实体，结果包含 file 路径
- `GetEntityRelations()` — 按 elementId 查询单个实体的所有关系

### 差距分析
- **缺少**：按文件路径批量查询所有实体及其内部/外部关系的专用接口
- **缺少**：文件浏览器中的图谱视图切换 UI
- **可复用**：节点类型颜色/形状映射（`NODE_TYPE_STYLES`）、边类型样式映射（`EDGE_TYPE_STYLES`）
- **可复用**：`readFileDrilldown` 中的文件路径匹配逻辑

## 前端图谱能力现状
- G6 v5 已集成，全局图谱页面已验证
- 力导向布局已配置，但不适合文件级图谱
- G6 支持 dagre 布局和 combo 分组，可直接使用
- 需要安装 `@antv/layout` 包以获取 dagre 布局算法
