# 方案设计

## 实施分批

由于改动面大，分三批实施：

### 批次 A：模板详情页改造 + 参数面板 + 存档点（本次）
- 删除元信息/版本创建表单
- 新增引擎参数面板组件
- 存档点（基于现有 TemplateVersion，前端改名）

### 批次 B：Codeset-Template 多对多绑定
- 新增数据模型 + API
- 图形模板画廊增加"添加到工作台"

### 批次 C：Codeset 工作台全面改造
- studio 页面重写
- 文件上传自动识别引擎
- 编辑/预览模式切换

## 批次 A 详细设计

### 1. 引擎参数 Schema 定义

前端定义每种引擎的参数 schema（纯前端，不存后端）：

```typescript
interface ParamDef {
  key: string          // 属性名
  label: string        // 显示名
  type: 'select' | 'color' | 'number' | 'text' | 'boolean'
  options?: string[]   // select 类型的选项
  default: any         // 默认值
  min?: number         // number 类型
  max?: number
  step?: number
}

interface ParamGroup {
  id: string           // 'graph' | 'node' | 'edge' | 'cluster'
  label: string        // '图级属性'
  icon: string         // emoji
  params: ParamDef[]
}

// 每种引擎一套 ParamGroup[]
const GRAPHVIZ_PARAMS: ParamGroup[] = [...]
const MERMAID_PARAMS: ParamGroup[] = [...]
const D2_PARAMS: ParamGroup[] = [...]
const PLANTUML_PARAMS: ParamGroup[] = [...]
```

### 2. 参数注入源码机制

参数面板修改后，前端将参数值序列化为引擎对应的全局属性语法，插入到源码头部：

- **Graphviz**: `graph [rankdir=LR, bgcolor="#fff"]; node [shape=box];`
- **Mermaid**: `%%{init: {'theme':'neutral', 'themeVariables': {...}}}%%`
- **D2**: 在源码顶部添加 `vars: { ... }` 或直接修改顶层 `style.*`
- **PlantUML**: `skinparam backgroundColor #fff` 等

### 3. 存档点 API

复用现有 `/templates/:id/versions` 接口：
- POST 创建新存档（前端传 title 作为存档名）
- GET 列表返回所有存档
- 前端 UI 改为存档时间线

### 4. 详情页新布局

```
┌─────────────────────────────────────────────┐
│ ← 返回   模板名称   [🧜 Mermaid] [保存存档] │
├──────────────────────┬──────────────────────┤
│                      │                      │
│    源码编辑器         │    渲染预览           │
│    (暗色主题)         │    (白色背景)         │
│                      │                      │
├──────────────────────┴──────────────────────┤
│  参数面板（折叠分组）                         │
│  ┌─ 📊 图级属性 ──────────────────────────┐ │
│  │ rankdir: [TB ▾]  bgcolor: [#fff 🎨]   │ │
│  └────────────────────────────────────────┘ │
│  ┌─ 🔵 节点属性 ──────────────────────────┐ │
│  │ shape: [box ▾]  fontsize: [14 ━━━━]    │ │
│  └────────────────────────────────────────┘ │
│  ► 🔗 边属性                                │
│  ► 📦 集群属性                               │
├─────────────────────────────────────────────┤
│  存档点时间线                                │
│  🔵 当前  •  存档 2026-03-15 14:30         │
│  ⚪ 存档 2026-03-15 13:00  [恢复]          │
│  ⚪ 初始版本  [恢复]                         │
└─────────────────────────────────────────────┘
```

## 变更文件清单

| 文件 | 变更 |
|------|------|
| `web/app/src/components/graph-renderer/params.tsx` | **新增**：参数面板组件 |
| `web/app/src/components/graph-renderer/param-schemas.ts` | **新增**：4 种引擎参数 schema |
| `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx` | **重写**：新布局 |
