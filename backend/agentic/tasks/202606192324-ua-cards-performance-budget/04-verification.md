# 04 验证记录

## 文档信息

- Task ID: 202606192324-ua-cards-performance-budget
- 需求标题: UA Cards 大图性能预算与缓存一致性
- 日期: 2026-06-19
- 负责人: Worker J

## 1. 验证计划

- 运行 UA Cards 相关 focused Vitest，覆盖路径、搜索、导出、layout/cache。
- 视改动范围决定是否运行 `npm run build`。
- 不启动 dev server，不部署，不运行 Docker Compose。

## 2. 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 初次 focused Vitest | `npm run test -- ...` | 失败；`web/app/node_modules` 缺失，`vitest: not found` |
| 安装前端依赖 | `npm ci` | 成功；安装 1349 个包；npm audit 报 31 个既有依赖漏洞，未在本任务处理 |
| UA Cards focused Vitest | `npm run test -- src/__tests__/codesets/ua-cards-performance-budget.test.ts src/__tests__/codesets/ua-cards-pathfinder-feature.test.ts src/__tests__/codesets/ua-cards-knowledge-search.test.ts src/__tests__/codesets/ua-cards-domain-search.test.ts src/__tests__/codesets/ua-cards-export-menu.test.ts src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 通过；6 个 test files，35 个 tests |
| Web build | `npm run build` | 通过；Next build 完成。输出包含既有 lint warnings，非本任务新增范围 |

## 3. 未覆盖项

- 未做移动端验证，符合用户明确边界。
- 未做真实浏览器交互冒烟；本切片主要是纯 helper 性能预算和 cache，已用 focused Vitest 覆盖。
- 未部署、未 push、未运行 Docker Compose。
