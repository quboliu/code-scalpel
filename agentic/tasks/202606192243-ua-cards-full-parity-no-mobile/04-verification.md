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

- 3000 live 症状级浏览器冒烟尚未在本轮执行；计划在下一轮功能合并或部署批次后统一执行。
