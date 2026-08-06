# 现状分析

## 重复代码位置
`web/app/src/lib/api.ts` 第 678-744 行

## 重复内容
- token 获取：`localStorage.getItem('token')` — 2 处
- auth header 注入：`Authorization: Bearer ${token}` — 2 处
- fetch 调用：`fetch(resolveApiBase() + endpoint, ...)` — 2 处
- 错误处理：`response.ok` 检查 + `response.json()` 解析错误 — 2 处
