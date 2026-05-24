# 命令与工具记录

## 文档信息

- Task ID: 202604021700-file-browser-refs-search-gotodef
- 日期: 2026-04-02

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Agent Explore | 探索后端 callers/search/definition API | ✅ 完整报告 |
| 2 | Grep `start_column\|end_column` | 确认列数据存储情况 | ✅ Proto 有但 Neo4j 未持久化 |
| 3 | Grep writer.go | 确认写入逻辑位置 | ✅ 两处写入点 |
| 4 | `npm run build` | 验证 Find All References | ✅ 通过 |
| 5 | `npm run build` | 验证 Search 面板 | ✅ 通过 |
| 6 | `go build ./...` | 验证后端 column 持久化改动 | ✅ 通过 |
| 7 | `npm run build` | 验证 GoToDef 精度升级 | ✅ 通过 |
