# 需求分析：API 层重复代码清理

## 需求背景
`lib/api.ts` 中 `fetchApi` 和 `fetchApiBlob` 共享 token 获取、auth header 注入、错误处理逻辑，代码重复约 15 行。

## 目标
提取公共逻辑为 `fetchRaw` 内部函数，消除重复。

## 非目标
- 不改变 API 行为
- 不改变类型定义

## 影响范围
- 仅 `web/app/src/lib/api.ts`

## 验收标准
1. `fetchApi` 和 `fetchApiBlob` 复用公共 fetch 逻辑
2. `npm run build` 构建通过
