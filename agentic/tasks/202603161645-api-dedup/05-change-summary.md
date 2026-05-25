# 修改说明

## 改了什么
提取 `fetchRaw` 公共函数，消除 `fetchApi` 和 `fetchApiBlob` 中重复的 token 获取、auth header 注入、错误处理逻辑。

## 改动了哪些文件
- `web/app/src/lib/api.ts`

## 配置/接口变更
- 无
