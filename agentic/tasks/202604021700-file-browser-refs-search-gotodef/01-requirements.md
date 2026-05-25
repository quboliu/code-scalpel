# 需求分析

## 文档信息

- Task ID: `202604021700-file-browser-refs-search-gotodef`
- 任务级别: A 级（常规任务）
- 日期: 2026-04-02

## 需求背景

文件浏览器 IDE 已完成核心框架和 Symbol Outline、Go to Definition（名称匹配）。本轮继续推进三项高价值功能：Find All References、全文检索、Go to Definition 精度升级。

## 目标

1. **Find All References** — 选中符号后查看所有调用/引用位置，利用已有 callers/callees/impact API
2. **Search 全文检索** — 替换 Search 面板占位符，对接 catalogEntities search API 实现实体级搜索
3. **Go to Definition 精度升级** — 后端 Neo4j 持久化 `start_column`/`end_column`，API 响应增加列信息，前端精确定位到列

## 非目标

- 不实现文件内容级 grep（无后端 API）
- 不实现 LSP 协议
- 不改动 analyzer（列数据已在提取中）

## 影响范围

### 前端
- `web/app/src/components/file-browser/references-panel.tsx` — 新增
- `web/app/src/components/file-browser/search-panel.tsx` — 新增
- `web/app/src/components/file-browser/monaco-viewer.tsx` — GoToDef 精度升级
- `web/app/src/components/file-browser/activity-bar.tsx` — 可能调整
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` — 集成

### 后端
- `pkg/graph/neo4j/writer.go` — 写入 start_column/end_column
- `pkg/graph/neo4j/analysis.go` — EntitySummary 增加 StartColumn/EndColumn，查询返回列信息

## 验收标准

1. Symbol Outline 或 Monaco 右键菜单中可触发 "Find All References"
2. References 结果按文件分组显示，每项含文件名、行号、符号名，点击可跳转
3. Search 面板输入关键词后搜索实体（函数、类型等），结果显示名称、类型、文件、行号
4. Search 结果点击可打开对应文件 Tab 并跳转到行
5. 后端 Neo4j 写入 start_column/end_column
6. entityDetail / fileDeclarations API 返回列信息
7. Monaco Go to Definition 使用列级精度定位
8. `go build ./...` 和 `npm run build` 均通过
