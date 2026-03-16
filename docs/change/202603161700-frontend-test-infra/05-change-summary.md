# 修改说明

## 改了什么
搭建前端单元测试基础设施，从零测试到 31 个测试通过。

## 新增依赖
- `vitest` — 测试框架
- `@testing-library/react` — React 组件测试
- `@testing-library/jest-dom` — DOM 断言扩展
- `jsdom` — 浏览器环境模拟
- `@vitejs/plugin-react` — Vitest React 支持

## 改动文件
- `package.json` — 新增 devDependencies + test/test:watch 脚本
- `vitest.config.ts` — 新增配置文件
- `src/__tests__/lib/api.test.ts` — API 工具函数测试
- `src/__tests__/lib/graph-types.test.ts` — Graph 工具函数测试（23 个）
- `src/__tests__/stores/auth-store.test.ts` — Auth store 测试
