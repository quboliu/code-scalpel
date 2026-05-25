# 需求分析：前端测试基础设施

## 需求背景
前端（Next.js + React）当前零测试覆盖，`package.json` 无任何测试依赖。需要建立最小可用的测试基础设施。

## 目标
- 引入 Vitest + React Testing Library 作为单元/组件测试框架
- 配置 TypeScript + path alias 支持
- 编写示范测试覆盖核心模块：API 工具函数、auth store、工具函数
- 添加 `npm test` 脚本

## 非目标
- 不搭建 E2E 测试（Playwright/Cypress）
- 不追求高覆盖率
- 不为所有组件写测试

## 影响范围
- `web/app/package.json` — 新增 devDependencies + test 脚本
- `web/app/vitest.config.ts` — 新增
- `web/app/src/__tests__/` — 新增测试文件

## 验收标准
1. `npm test` 可运行且通过
2. 至少 3 个测试文件覆盖不同模块
3. 支持 `@/*` path alias
