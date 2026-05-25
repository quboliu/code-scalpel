# 现状分析

## 当前实现
- 文件：`web/app/src/app/(dashboard)/graph-db/[codesetId]/qa/page.tsx`
- 当前使用 iframe 加载 `/codesets/${codesetId}/qa` 页面
- 仅 21 行代码，功能完全依赖外部页面

## 关键代码路径
- API 层已有 `api.graph.qa(projectId, question)` 返回 `QAResponse` 类型
- `QAResponse` 包含 `answer`、`cypher`、`columns`、`rows`、`total_rows`、`error`、`sources` 字段
- `QASource` 类型已定义：包含 `name`、`qualified_name`、`entity_type`、`file`、`start_line`、`end_line`、`score`、`source`

## 已知问题
- iframe 方式无法与主应用共享状态和样式
- iframe 加载延迟影响用户体验

## 相关模块
- `@/lib/api`：API 客户端，包含 `QAResponse` 和 `QASource` 类型
- `@/lib/i18n`：国际化，已有 `graphDb.qa` 和 `graphDb.qaDesc` 翻译
- `@/components/ui/*`：UI 组件库（Button、Card、ScrollArea、Input 等）
