# 04 验证记录

## 1. 验证环境

- Worktree: `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-feat-ua-cards-graph-contracts`
- Branch: `feat/ua-cards-graph-contracts`
- Baseline: `main` / `origin/main` / `FETCH_HEAD` 均为 `00cd731af2289cbd66707d6fd5f7c2a5e4968df3`
- 前端目录: `web/app`
- 依赖处理: worktree 无 `web/app/node_modules`，按任务允许临时软链主工作区 `web/app/node_modules`；验证完成后已移除软链。

## 2. 验证命令与结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 目标 Vitest | `npm test -- src/__tests__/codesets/ua-cards-graph-contracts.test.ts` | 通过，1 个测试文件、7 个测试用例全部通过 |
| TypeScript | `npx tsc --noEmit` | 首次失败，原因是测试 fixture helper 的 overload / `Omit<Record<...>>` 写法丢失已知字段；修复后通过 |
| Lint | `npm run lint` | 通过；输出仓库既有 React hook / a11y warning，无本任务新增 error |

## 3. 关键验证覆盖

- 合法 domain graph 可被 `isCardsUaDomainGraph` / `isCardsUaGraph` 接受。
- 合法 knowledge graph 可被 `isCardsUaKnowledgeGraph` / `isCardsUaGraph` 接受。
- code graph kind `code` 可被基础 graph contract 接受，同时不会被 domain / knowledge guard 误收。
- 未知 graph kind、未知 domain node type、未知 knowledge edge type、非对象输入均 fail closed，返回 `false` 或 `null`，不抛异常。
- `normalizeCardsUaGraph` 会在拷贝上标准化 kind、node type、edge type、direction、complexity 和 `domainMeta.entryType` 的大小写与空白，不修改原输入。
- malformed optional metadata（例如未知 `domainMeta.entryType`）返回 `null`。

## 4. Lint Warning 说明

`npm run lint` 退出码为 0。输出的 warning 分布在既有页面、Space、Graph、doc collection、kg graph 等文件，主要是 `react-hooks/exhaustive-deps` 和一处 a11y / `img` warning。本任务没有修改这些文件，也没有新增 lint error。

## 5. 结论

最小必要验证已完成。UA graph contract 类型、guard 与 helper 满足 fail-closed 要求，可作为后续 DomainGraph / KnowledgeGraph 原生数据接入前置基础。

## 6. 主线接收验证

- 接收方式: 在 `main` 上 cherry-pick worker commit `2fc4ca5b`，生成主线提交 `ab05cf17`。
- 主线验证:
  - `npm test -- src/__tests__/codesets/ua-cards-graph-contracts.test.ts`: 通过，7 tests。
  - `npx tsc --noEmit`: 通过。
  - `npm run lint`: 通过，仅有仓库既有 warning。
- 结论: 主线接收无冲突、无新增编译或 lint 错误。
