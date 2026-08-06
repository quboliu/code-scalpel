# 04 验证记录

## 第一轮并行合并验证

### 合并内容

第一轮已合入以下非移动端 UA Cards parity 切片：

| 切片 | 分支/提交 | 合并结果 |
| --- | --- | --- |
| Active view 导航合同 | `feat/ua-cards-active-view-contract` / `2baf94b5` | 已合入 `main`，合并提交 `d584a75c` |
| 桌面 onboarding force/query | `feat/ua-cards-onboarding-force-desktop` / `5303cf96` | 已合入 `main`，合并提交 `a64ccd23` |
| Current-view export 语义 | `feat/ua-cards-current-view-export` / `abfee77a` | 已合入 `main`，合并提交 `00a8895a` |
| Native domain 详情面板 | `feat/ua-cards-detail-panels` / `6001f1b2` | 已合入 `main`，合并提交 `ffe8d84c` |
| Search / Command source-aware | `feat/ua-cards-search-command-sources` / `758f05bb` | 已合入 `main`，合并提交 `e3f2ffa2` |

### 自动化验证

在 `web/app` 执行 Cards focused suite：

```bash
npm test -- ua-cards-navigation-history.test.ts ua-cards-domain-info-panel.test.tsx ua-cards-export-menu.test.ts ua-cards-onboarding-dismiss-parity.test.tsx ua-cards-parity-smoke.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-domain-native-adapter.test.ts
```

结果：通过。8 个测试文件、47 个测试用例全部通过。

Search / Command source-aware 合并后追加执行：

```bash
npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx ua-cards-navigation-history.test.ts ua-cards-domain-info-panel.test.tsx ua-cards-export-menu.test.ts ua-cards-onboarding-dismiss-parity.test.tsx ua-cards-parity-smoke.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-domain-native-adapter.test.ts
```

结果：通过。12 个测试文件、60 个测试用例全部通过。

在 `web/app` 执行生产构建：

```bash
npm run build
```

结果：通过。Next.js build 完成，存在既有 ESLint warning，但没有新增 build error。

Search / Command source-aware 合并后再次执行 `npm run build`，结果：通过。Next.js build 完成，仍只有既有 ESLint warning。

### 尚未执行

## 3000 live 部署与症状级验证

在 Search / Command source-aware 合并后的 `main` 上部署 frontend：

```bash
docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend
```

结果：成功。`codescalpel-frontend` 使用 `code-scalpel:latest` 重新创建并启动，端口 `3000` 暴露正常。

HTTP 检查：

```bash
curl -I --max-time 20 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

结果：`HTTP/1.1 200 OK`。

真实 Chromium 冒烟：

- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 结果：Cards shell、header、main、结构/领域/知识切换按钮均存在。
- 结果：切到 knowledge 后 `ua-cards-mode-knowledge` 激活，DOM 中有 React Flow 节点和边。
- 结果：console error 为 0。
- 截图：`/tmp/ua-cards-smoke.png`。

观察到的待排查现象：

- 自动冒烟里点击 domain 按钮后，active button 仍显示 structural。需要后续确认是 domain source 不可用导致回退、点击命中问题，还是当前 source gate 缺少明确状态。

## 第二轮 H：Path / Focus source-aware 合并验证

合并内容：

| 切片 | 分支/提交 | 合并结果 |
| --- | --- | --- |
| Path / Focus source-aware | `feat/ua-cards-path-focus-source-aware` / `4839cd1d` | 已合入 `main`，合并提交 `af8f42a9` |

Focused tests：

```bash
npm test -- ua-cards-pathfinder-feature.test.ts ua-cards-pathfinder-source-aware.test.tsx
```

结果：通过。2 个测试文件、13 个测试用例全部通过。

兼容性 focused tests：

```bash
npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx ua-cards-navigation-history.test.ts
```

结果：通过。5 个测试文件、23 个测试用例全部通过。

生产构建：

```bash
npm run build
```

结果：通过。Next.js build 完成，仍只有既有 ESLint warning。

## 第二轮 J：Performance budget 合并验证

合并内容：

| 切片 | 分支/提交 | 合并结果 |
| --- | --- | --- |
| Performance budget | `feat/ua-cards-performance-budget` / `6095bb66` | 已合入 `main`，合并提交 `9db8432d` |

Performance worktree rebase 后验证：

```bash
npm test -- ua-cards-performance-budget.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-knowledge-search.test.ts ua-cards-domain-search.test.ts ua-cards-export-menu.test.ts ua-cards-knowledge-graph-prototype.test.tsx
```

结果：通过。6 个测试文件、37 个测试用例全部通过。

```bash
npm test -- ua-cards-pathfinder-source-aware.test.tsx
```

结果：通过。1 个测试文件、3 个测试用例全部通过。

```bash
npm run build
```

结果：通过。Next.js build 完成，仍只有既有 ESLint warning。

合并到 main 后验证：

```bash
npm test -- ua-cards-performance-budget.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-pathfinder-source-aware.test.tsx ua-cards-knowledge-search.test.ts ua-cards-domain-search.test.ts ua-cards-export-menu.test.ts ua-cards-knowledge-graph-prototype.test.tsx
```

结果：通过。7 个测试文件、40 个测试用例全部通过。

```bash
npm test -- ua-cards-command-registry.test.tsx ua-cards-navigation-history.test.ts ua-cards-domain-info-panel.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx
```

结果：通过。5 个测试文件、25 个测试用例全部通过。

```bash
npm run build
```

结果：通过。Next.js build 完成，仍只有既有 ESLint warning。
