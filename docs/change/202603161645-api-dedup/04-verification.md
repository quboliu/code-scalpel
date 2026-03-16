# 验证说明

## 构建验证
- `npx next build` 构建通过，无错误

## 变更内容
- 提取 `fetchRaw` 公共函数，统一 token 注入 + fetch + 错误处理
- `fetchApi` 和 `fetchApiBlob` 各自仅负责请求头差异和响应解析
- 代码减少约 15 行
