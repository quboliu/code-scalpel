# 验证记录

## 自动化验证

- `npm run test -- ua-cards-search-mode.test.ts`
  - 首次失败：symbol 候选从 `candidateFromSelection` 进入 `candidateFromSymbol` 时未携带 `selection`，导致结果在 `CardsSearchResult` 类型过滤中被丢弃。
  - 修正后通过，1 个测试文件、5 个测试全部通过。
- `npm run test -- ua-cards-search-keyboard-navigation.test.tsx`
  - 通过，1 个测试文件、6 个测试全部通过。
- `npx tsc --noEmit`
  - 通过。
- `npm run lint`
  - 通过；仅有既有 warning。
- `npm run build`
  - 通过，Next.js 生产构建成功。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 成功。
  - 因本切片新增 `fuse.js` 并改变 `package-lock.json`，Docker deps image 的 `npm ci` 缓存层失效，首次重建耗时约 5 分钟。后续同一 lockfile 的构建会复用该 deps image。
  - `codescalpel-frontend` 已重建并启动在 3000。

## 症状级验证

- 使用 `frontend-verify` 打真实 3000 页面：
  - 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 操作：搜索框输入 `context assembler`。
  - 结果：搜索下拉打开，候选数为 5，包含 `ContextAssembler` 相关结果。
  - Console error：0。
  - 截图：`/tmp/ua-cards-fuse-search-parity.png`。

## 额外观察

提交前发现工作区已有无关脏文件：`agentic/tasks/202606060048-homepage-redesign/mockups/v2/hero-frontend-replication.prompt.md`。该文件不属于本任务，本任务不修改、不暂存、不提交。

## 结论

本切片已通过目标测试、类型检查、lint、生产构建、部署和真实浏览器验证。Cards fuzzy 搜索已升级为 UA 风格 Fuse.js 加权模糊搜索，同时 semantic 模式继续保留图谱上下文能力。
