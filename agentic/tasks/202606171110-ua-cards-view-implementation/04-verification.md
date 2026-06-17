# 验证记录：UA 风格 Cards graph 首版

## 自动化测试

- `npm run test -- ua-cards-model`
  - 结果：通过。
  - 覆盖：GeoJSON 到 Cards model 的三层结构、layer/package/detail slice、file/symbol selection、relation neighbor。
- 本轮语言切换改动后再次执行 `npm run test -- ua-cards-model`，结果通过。

## 构建验证

- `npm run build`
  - 结果：通过。
  - 说明：构建过程中仍有仓库既有 lint warning，均不来自本次 Cards 文件；Next build 最终退出码为 0。
- 本轮语言切换改动后再次执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。

## 部署验证

- 已将 feature worktree 的 standalone 构建部署到 `http://192.168.67.3:3002`。
- 当前 3002 进程：`next-server`，PID `510029`。
- 验证页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。

## 浏览器症状级验证

使用 `frontend-verify` + Chromium 打真实 3002 endpoint。

验证结果：

- 首次访问 onboarding 可见，`Skip forever` 可关闭。
- 关闭 onboarding 后 overview 层：
  - React Flow node DOM：8 个 layer card。
  - React Flow edge DOM：6 条 layer 聚合边。
  - 右侧 Project Tour 可见。
  - header 包含 `Overview / Learn / Deep Dive`。
  - console error：0。
- 搜索 `ContextAssembler`：
  - 下拉结果：5 个。
  - 包含隐藏/聚合 symbol 结果。
  - 点击首个结果后进入 `Project Overview / Shared Packages / pkg/rag`。
  - 右侧显示 `context.go` 文件和 `ContextAssembler` 等符号列表。
  - 选中 file card 被居中，DOM 中选中节点数为 1。
  - console error：0。
- 语言切换：
  - 清空 `code-scalpel-cards-locale` 后进入页面，默认显示中文。
  - header 可见 `English` 切换按钮。
  - 点击 `English` 后切换英文，header 可见 `中文` 按钮。
  - localStorage 写入 `code-scalpel-cards-locale=en`。
  - 刷新后仍保持英文。
  - 中英文 header 高度均为 70px，没有因语言切换发生换行。
  - console error：0。

截图证据：

- `/tmp/ua-cards-overview-v7.png`
- `/tmp/ua-cards-after-contextassembler-v7.png`
- `/tmp/ua-cards-onboarding-v5.png`
- `/tmp/ua-cards-search-contextassembler-v6.png`
- `/tmp/ua-cards-locale-zh-final.png`
- `/tmp/ua-cards-locale-en-final.png`

## 已知剩余差距

- 目前不是逐文件复制 UA 全部组件；Diff、Path Finder、Code Viewer 入口已有外观，但完整业务能力尚未搬迁。
- package detail 仍是 file/symbol/portal 直接展示；尚未实现 UA container 折叠/展开及聚合边替换机制。
- 未渲染 symbol 的搜索结果会定位到所属 file，而不是直接显示 symbol card；这是当前 symbol 渲染预算下的有意取舍。
