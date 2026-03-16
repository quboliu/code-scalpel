# 方案设计

## 变更方案
提取 `fetchRaw` 函数，负责 token 注入 + fetch + 错误检查，返回 `Response` 对象。`fetchApi` 和 `fetchApiBlob` 各自只负责请求头设置和响应解析。

## 回滚方案
git revert
