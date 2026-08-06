# 验证记录：UA Cards Path / Focus source-aware parity

## 验证环境

- worktree：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-feat-ua-cards-path-focus-source-aware`
- 分支：`feat/ua-cards-path-focus-source-aware`
- 基线：`e754a020`
- 范围：仅 web/app 前端单测与 build；未 push、未部署、未跑 compose。

## 实际验证

### 依赖准备

首次执行 focused Vitest 时，`web/app` 缺少本地 `node_modules`，`npx` 临时安装的 Vitest 无法解析项目 `vitest.config.ts` 中的 `vitest/config` 和 `@vitejs/plugin-react`。随后在任务 worktree 的 `web/app` 内执行：

```bash
npm ci --ignore-scripts --no-audit --no-fund
```

结果：成功安装本地依赖，只产生 ignored `web/app/node_modules/`。

### Focused Vitest

```bash
npx vitest run src/__tests__/codesets/ua-cards-pathfinder-feature.test.ts src/__tests__/codesets/ua-cards-pathfinder-source-aware.test.tsx
```

结果：通过。

```text
Test Files  2 passed (2)
Tests       13 passed (13)
```

### Build

```bash
npm run build
```

结果：通过。Next build 完成 production build、lint/type check、static page generation 和 build traces。输出中存在仓库既有 ESLint warnings，均不在本任务修改范围内，未阻断 build。

## 验证结论

- PathFinder 纯函数与 UI/hook source-aware 合同已由 focused Vitest 覆盖。
- `CardsGraphView` 的 TypeScript/Next 编译路径已由 `npm run build` 覆盖。
- 未执行部署、未 push、未跑 compose。
