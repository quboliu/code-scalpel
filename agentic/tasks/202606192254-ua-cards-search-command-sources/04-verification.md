# 04 验证记录

## 1. 自动化验证

在本 worktree 的 `web/app` 执行：

```bash
npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx
```

结果：通过。4 个测试文件、13 个测试用例全部通过。

## 2. 覆盖范围

- Domain search：覆盖 native / projected domain graph 的搜索结果与 reveal target。
- Knowledge search：覆盖 knowledge result 的 `source` 与 `revealNodeId`。
- Structural search：覆盖结构搜索 result 的 `scope/source/revealNodeId`。
- Command registry：覆盖 view-aware action、tour action、视图切换 action 和基础命令执行。

## 3. 尚待主线验证

本分支基于旧 `main` 开发，需 rebase 到总控第一轮合并后的最新 `main`，解决 `CardsGraphView.tsx` 附近冲突后，再在主分支运行合并后 Cards focused suite 与 `npm run build`。
