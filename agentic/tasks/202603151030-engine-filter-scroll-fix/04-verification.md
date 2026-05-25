# 部署与验证

## 构建/编译检查

- `go build ./pkg/api/template/...` ✅ 无错误
- `npx tsc --noEmit`（前端 TypeScript 检查）✅ 无错误

## 核心场景验证说明

以下场景需人工冒烟验证：

1. **引擎标签初次加载**：访问 `/graph-templates`，不等任何操作，确认 All/Mermaid/Graphviz/D2/PlantUML 五个标签均出现且数量正确
2. **引擎标签计数精确**：服务端 `engine_counts` 返回值应与数据库实际数量一致
3. **滚动恢复**：浏览列表到中间位置 → 点击某个模板 → 点击浏览器返回 → 确认页面停在原来位置而非顶部
4. **无 sessionStorage 记录时**：直接访问列表页，不应发生异常滚动

## 部署步骤

1. 重新构建后端：`go build ./...`
2. 重新构建前端：`npm run build`（或开发服务器热重载自动生效）
3. 重启后端服务
