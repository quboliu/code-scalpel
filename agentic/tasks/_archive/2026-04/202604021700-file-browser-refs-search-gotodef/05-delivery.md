# 交付总结与闭环

## 文档信息

- Task ID: `202604021700-file-browser-refs-search-gotodef`
- 日期: 2026-04-02

## 变更说明

### 改了什么

三项 IDE 增强功能：Find All References、实体级全文检索、Go to Definition 列级精度升级。

### 为什么这么改

上一轮 IDE 升级交付文档中的后续待办，利用已有后端 API 能力（callers/callees/catalogEntities/fileDeclarations）最大化前端功能。

### 改动文件清单

**新增文件**:
- `web/app/src/components/file-browser/references-panel.tsx` — 引用面板（按文件分组，caller/callee 图标区分）
- `web/app/src/components/file-browser/search-panel.tsx` — 实体搜索面板（多类型并行查询）

**修改文件**:
- `pkg/graph/neo4j/writer.go` — 写入 start_column/end_column 到 Neo4j
- `pkg/graph/neo4j/analysis.go` — EntitySummary 加列字段，fileDeclarations/entityDetail 查询返回列
- `web/app/src/lib/api.ts` — AnalysisEntity 加 start_column/end_column
- `web/app/src/components/file-browser/symbol-outline.tsx` — Find References 按钮
- `web/app/src/components/file-browser/monaco-viewer.tsx` — Shift+F12、列精度定位
- `web/app/src/components/file-browser/use-file-browser-store.ts` — references 面板状态
- `web/app/src/components/file-browser/index.ts` — 导出新组件
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` — 集成全部功能

### 配置/接口/数据变更

- **后端 API 变更**: fileDeclarations 和 entityDetail 响应增加 `start_column, end_column` 字段（向后兼容，新增字段）
- **数据库变更**: Neo4j 节点新增 `start_column, end_column` 属性（需重新运行分析才生效）
- 无新增 npm 依赖

### 回滚预案

- 后端：Git revert，已有数据中 column 属性不影响查询
- 前端：Git revert

### 已知限制

- Search 为实体级搜索（函数、类型、接口等），非文件内容级 grep
- Find All References 依赖图数据库中的 CALLS 关系，覆盖面取决于分析质量
- 列精度需重新分析项目才能生成 column 数据
- References 面板固定 200px 高度，暂不支持拖拽调整

## 闭环验收

### 需求完成情况

| 需求项 | 完成状态 |
|--------|----------|
| Find All References — Symbol Outline 触发 | ✅ |
| Find All References — Monaco Shift+F12 | ✅ |
| Find All References — 按文件分组显示 | ✅ |
| Search 面板 — 替换占位符 | ✅ |
| Search 面板 — 多类型并行搜索 | ✅ |
| Search 面板 — 结果点击跳转 | ✅ |
| GoToDef 精度 — 后端 Neo4j 存储列数据 | ✅ |
| GoToDef 精度 — API 返回列信息 | ✅ |
| GoToDef 精度 — Monaco 列级定位 | ✅ |
| go build 通过 | ✅ |
| npm run build 通过 | ✅ |

### 验证证据

- `go build ./...` 编译成功
- `npm run build` 构建成功，无错误

### 上线建议

可发布。注意事项：
1. 已有项目需重新运行分析才能获得列精度数据
2. Search 并行查询 5 个类型，注意后端负载

### 后续待办

1. 文件内容级 grep 搜索（需后端新增 API）
2. Split View 分屏查看
3. References 面板高度可调
4. Search 增加更多实体类型（Variable, Constant 等）
5. Find All References 支持 interface implementations
