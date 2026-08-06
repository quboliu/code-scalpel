# 04 验证

## 文档信息

- Task ID: 202606190123-ua-cards-symbol-reveal-detail-level
- 需求标题: UA Cards 符号 reveal 自动提升详情层级
- 日期: 2026-06-19
- 负责人: Codex

## 验证计划

- 目标单测验证 symbol reveal 提升规则。
- lint、typecheck、build。
- 部署到 3000。
- live 搜索 rendered symbol，确认右侧显示 symbol InfoPanel 且 console error 为 0。

## 实际结果

### 1. 目标单测

命令：

```bash
cd web/app
npm test -- --run src/__tests__/codesets/ua-cards-detail-level.test.tsx src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx
```

结果：通过。2 个测试文件、11 个测试用例全部通过。

### 2. Lint / Typecheck / Build

- `npm run lint`: 通过；仅有仓库既有 React hooks / a11y warning，无本任务新增 error。
- `npx tsc --noEmit`: 通过。
- `npm run build`: 通过；构建过程同样只有既有 warning。

### 3. 部署

命令：

```bash
scripts/deploy-frontend-cached.sh
```

结果：成功。脚本复用 `code-scalpel-deps:286086dcce9c6d69`，重建并替换 `codescalpel-frontend`，3000 已运行最新构建。

### 4. 真实前端冒烟

验证地址：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

验证路径：

1. 打开 Cards 视图。
2. 搜索 `client`。
3. 点击不带“聚合”的 rendered symbol 候选：`StructClientpkg/graph/neo4j/client.go99%`。
4. 等待导航稳定后读取右侧 InfoPanel 与 detail level 状态。

验证结果：

- 右侧 InfoPanel 显示 symbol identity：`Struct简单Client...`。
- `ua-cards-detail-level-symbol` 的 `aria-pressed` 为 `true`。
- `ua-cards-detail-level-file` 的 `aria-pressed` 为 `false`。
- symbol badge 文本为 `Struct`。
- symbol badge style 为 `border-color: var(--color-node-class); color: var(--color-node-class);`。
- 可见节点列表包含 `Struct3 连接Client...`。
- console error 为 0。
- 截图已保存到 `/tmp/ua-cards-symbol-reveal-detail-level.png`。截图中仍有新手引导遮罩，但 DOM 级症状验证已经确认修复生效。

### 5. 结论

本轮修复已闭环。之前“点击 rendered symbol 后右侧回到概览”的问题，在 3000 live 上已修复：明确 reveal symbol 时会自动切到 symbol detail level，并稳定显示 symbol InfoPanel。
