# 04 部署与验证

## 文档信息

- Task ID: 202606191109-ua-cards-knowledge-panel-relations
- 需求标题: Cards Knowledge/Info 面板展示 UA 风格关系
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: 本地 worktree，未部署 live

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端 lint | `npm run lint` | 通过 | 仅有仓库既有 warning，无本次文件 error |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Knowledge/Info 面板聚焦测试 | `npx vitest run src/__tests__/codesets/ua-cards-knowledge-info-panel.test.tsx --reporter verbose` | 通过，1 file / 4 tests | 覆盖关系分组、空态、点击 reveal |
| Cards knowledge 相关测试 | `npx vitest run src/__tests__/codesets/ua-cards-knowledge-info-panel.test.tsx src/__tests__/codesets/ua-cards-knowledge-search.test.ts src/__tests__/codesets/ua-cards-knowledge-source-api.test.ts src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts --reporter verbose` | 通过，5 files / 23 tests | 覆盖 adapter、source api、search、graph prototype 与本次面板 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 后端/依赖集成 | 未执行 | 不适用 | 本任务不改后端、数据库、compose 或公共接口 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 有 graph edges 和 meta 关系 | outgoing / incoming 分组稳定展示，edge 优先，meta 补充 | 聚焦测试通过 | 是 |
| 无关系数据 | 显示明确空态，不抛错、不伪造数据 | 聚焦测试通过 | 是 |
| 点击可解析关系项 | 调用 `onReveal(targetNodeId)` | 聚焦测试通过 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 未运行 docker compose。
3. 未 push。

## 6. 实际验证结果

### 6.1 成功项

- 聚焦测试 4/4 通过。
- Cards knowledge 相关测试 23/23 通过。
- `npm run lint` 退出码 0。

### 6.2 失败项

- 初次运行 `npm test -- --run ...` 失败，原因是 worktree 未安装 `node_modules`，`vitest` 不存在。
- 尝试用 glob 跑相关测试时 Vitest 未匹配文件，改用 `rg --files` 找到明确路径后通过。

### 6.3 无法验证项

- 原因: 本地改动未部署到 live，frontend-verify skill 打 live endpoint，直接运行会验证不到本次代码；用户也要求不跑 compose。
- 风险: 仍可能存在真实页面布局细节问题。
- 替代验证: 组件级 DOM 行为测试 + 相关 Cards knowledge 测试 + lint。

## 7. 验证证据

- 聚焦测试输出: `Test Files 1 passed (1)`, `Tests 4 passed (4)`。
- 相关测试输出: `Test Files 5 passed (5)`, `Tests 23 passed (23)`。
- lint 输出: `next lint` 退出码 0，仅报告既有 warning。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本地最小验证要求。
- 是否存在阻塞: 无阻塞；剩余风险是未做部署后真实浏览器症状级验证。
