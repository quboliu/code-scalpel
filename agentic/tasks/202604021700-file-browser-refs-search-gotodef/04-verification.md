# 部署与验证

## 文档信息

- Task ID: `202604021700-file-browser-refs-search-gotodef`
- 日期: 2026-04-02

## 构建检查

- `go build ./...` ✅ 构建成功
- `npm run build` ✅ 构建成功
- files 页面包体积：45.1kB（合理增长）

## 变更文件验证

### 后端
| 文件 | 变更类型 | 状态 |
|------|----------|------|
| `pkg/graph/neo4j/writer.go` | 写入 start_column/end_column | ✅ |
| `pkg/graph/neo4j/analysis.go` | EntitySummary 加列字段 + 查询返回列 | ✅ |

### 前端
| 文件 | 变更类型 | 状态 |
|------|----------|------|
| `web/app/src/lib/api.ts` | AnalysisEntity 加 start_column/end_column | ✅ |
| `references-panel.tsx` | 新增引用面板 | ✅ |
| `search-panel.tsx` | 新增搜索面板 | ✅ |
| `symbol-outline.tsx` | 加 Find References 按钮 | ✅ |
| `monaco-viewer.tsx` | Shift+F12 + 列精度定位 | ✅ |
| `use-file-browser-store.ts` | 引用面板状态 | ✅ |
| `index.ts` | 导出新组件 | ✅ |
| `page.tsx` | 集成所有功能 | ✅ |

## 冒烟验证

需手动验证：
1. Symbol Outline 中 Search 图标按钮触发 Find References
2. Monaco 右键 "Find All References" + Shift+F12
3. References 面板按文件分组显示，点击跳转
4. Search 面板输入搜索，结果显示
5. Search 结果点击跳转
6. Go to Definition 跳转到正确列位置（需重新分析已有项目）
