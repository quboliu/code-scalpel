# 04 验证

## 文档信息

- Task ID: 202606190101-ua-cards-node-color-parity
- 需求标题: UA Cards 节点色彩语义对齐
- 日期: 2026-06-19
- 负责人: Codex

## 验证计划

- 目标单测覆盖色彩映射、概览面板、信息面板。
- 前端类型检查、lint、build。
- 部署 3000 后做真实页面冒烟。

## 实际结果

### 1. 目标单测

命令：

```bash
cd web/app
npm test -- --run src/__tests__/codesets/ua-cards-node-colors.test.ts src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx
```

结果：通过。3 个测试文件、9 个测试用例全部通过。

### 2. Lint / Typecheck / Build

- `npm run lint`: 通过；仅有仓库既有 React hooks / a11y warning，无本任务新增 error。
- `npx tsc --noEmit`: 通过。
- `npm run build`: 通过；构建过程同样只有既有 lint warning。

### 3. 部署

命令：

```bash
scripts/deploy-frontend-cached.sh
```

结果：成功。脚本复用 `code-scalpel-deps:286086dcce9c6d69`，没有重新跑完整依赖安装；已重建并替换 `codescalpel-frontend`，3000 使用最新 frontend 镜像。

### 4. 真实前端冒烟

验证地址：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

验证结果：

- Cards dashboard shell 存在，几何为 `1500x920`。
- `--color-node-file` 变量在 live 页面存在，值为 `#4a7c9b`。
- 概览面板 package 色点使用 `background: var(--color-node-module)`。
- 概览面板 file 色点使用 `background: var(--color-node-file)`。
- 概览面板 symbol 进度条使用 `background: var(--color-node-function)`。
- 文件类别 code 色点使用 `background: var(--color-node-function)`。
- console error 为 0。
- 截图已保存到 `/tmp/ua-cards-node-color-parity-overview.png`，页面非空；截图中有新手引导遮罩，不影响 DOM 级验证。

### 5. 额外发现

在尝试通过搜索和文件子节点列表进入符号详情做 live 验证时，发现一个独立问题：

- 搜索结果里带“聚合”的符号会回落到文件节点，这是当前模型对未渲染符号的既有行为。
- 对部分不带“聚合”的 rendered symbol，点击后 sidebar 会回到概览。结合源码看，根因很可能是 `CardsGraphView` 中 `selectedNodeId && !visibleNodeIds.has(selectedNodeId)` 的清空逻辑在 context 切换期间把 symbol selection 清掉。
- 该问题不属于本轮“节点色彩语义对齐”的改动范围；本轮已通过单测覆盖 symbol identity badge 的主题变量映射，live 上已验证概览变量消费。

该发现应进入下一轮 UA 对标切片：修复搜索/子节点进入符号详情时 selection 被清空的问题。
