# 方案设计

## 技术选型
- **Vitest** — 与 Vite 生态兼容、速度快、API 与 Jest 兼容
- **@testing-library/react** — React 组件测试标准库
- **jsdom** — 浏览器环境模拟

## 新增文件
- `vitest.config.ts` — Vitest 配置（path alias、jsdom 环境）
- `src/__tests__/lib/api.test.ts` — API 工具函数测试
- `src/__tests__/lib/graph-types.test.ts` — Graph 工具函数测试
- `src/__tests__/stores/auth-store.test.ts` — Auth store 测试

## 回滚方案
git revert + `npm install`（删除测试依赖）
