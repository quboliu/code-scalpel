# 05 交付总结

## 1. 需求分析摘要

本任务补齐 Cards 视图 UA 对标中的移动端真实页面门禁。现有脚本只验证桌面布局，无法覆盖 UA-style 移动端 top bar、bottom nav、drawer、移动搜索和移动 Knowledge 视图。

## 2. 现状分析摘要

产品 UI 已经具备移动端 shell 和 controls；缺口在 live smoke 脚本。旧脚本默认查找桌面按钮和侧栏，在移动 viewport 下不适用。

## 3. 设计方案摘要

在 `scripts/verify-ua-cards-parity.cjs` 中按 viewport 宽度自动分支。默认 `1500x920` 继续走桌面 profile；`width <= 767` 走 mobile profile。移动 profile 覆盖 shell、canvas、bottom nav、search、tabs、drawer、Path Finder、Knowledge 模式和节点选择。

## 4. 实施内容

- 增加 mobile viewport profile 判定。
- 增加移动端 selector。
- 增加移动端检查函数:
  - `checkMobileShell`
  - `checkMobileTabsAndSearch`
  - `checkMobileDrawerTools`
  - `checkMobileKnowledgeMode`
- 保留桌面检查原行为。

## 5. 验证结果

- `node --check scripts/verify-ua-cards-parity.cjs`: 通过。
- 桌面 live smoke: 通过，console errors 0。
- 移动 live smoke (`CS_VIEWPORT=390x844`): 通过，console errors 0。
- 移动截图: `/tmp/ua-cards-mobile-live.png`，console errors 0。

## 6. 闭环结论

已闭环。Cards UA live smoke 现在同时覆盖桌面和移动端关键路径，后续移动端 UI 回归可以被真实页面门禁捕获。
