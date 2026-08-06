# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只修改 live smoke，不改产品代码 | 快速增加验证 | `?` 行为仍不对齐 UA | 放弃 |
| B | 在 `useCardsKeyboardShortcuts` 内根据 `helpOpen` 调用 `closeHelp/openHelp` | 改动小，贴近事件语义 | toggle 逻辑留在 hook 内 | 采用 |
| C | 在 `useCardsDashboardChrome` 增加 `toggleHelp` 并传入 hook | chrome API 更完整 | 需要多处类型/调用传递，当前只有快捷键使用 | 暂不采用 |

## 2. 最终方案

- 在 `useCardsKeyboardShortcuts` 的 help 分支中：
  - 如果 `helpOpen` 为 true，调用 `closeHelp()`。
  - 否则调用 `openHelp()`。
- 扩展 live smoke：
  - 增加 selector: 帮助层、搜索框、导出按钮/菜单、路径查找弹窗。
  - 增加 `checkKeyboardShortcuts`：
    - 按 `Shift+/` 打开帮助层，再按 `Shift+/` 关闭。
    - 按 `/` 聚焦搜索框。
    - 按 `f` 打开筛选面板，按 `Escape` 关闭。
    - 按 `e` 打开导出菜单，按 `Escape` 关闭。
    - 按 `p` 打开路径查找弹窗，按 `Escape` 关闭。

## 3. 实施切片

1. 产品行为切片: 修改 `?` 帮助快捷键 toggle。
2. 单测切片: 增加 chrome hook 的 toggle 能力或快捷键回归测试，确保帮助状态可预期。
3. live smoke 切片: 将核心快捷键路径加入真实部署门禁。
4. 验证切片: 跑 focused tests、构建、部署、live smoke。

## 4. 变更点

- `useCardsKeyboardShortcuts.ts`
- `scripts/verify-ua-cards-parity.cjs`
- 相关测试文件按实际需要更新。

## 5. 接口/数据结构变更

- 无后端接口变更。
- 无数据结构变更。
- live smoke 输出 JSON 增加一项检查结果。

## 6. 兼容性

- 鼠标点击帮助按钮仍保持打开行为。
- Escape 关闭顺序不变。
- `/` 等快捷键仍遵守输入框防误触策略。

## 7. 回滚方案

- 回滚本任务 commit 即可恢复旧行为。
- live smoke 新检查若因环境偶发失败，可以临时跳过脚本执行，但产品代码无需配置开关。

## 8. 验证方案

- `npm test -- ua-cards-shortcut-registry.test.tsx ua-cards-dashboard-shell.test.tsx`
- `npm run build`
- `scripts/deploy-frontend-cached.sh`
- 使用 `scripts/verify-ua-cards-parity.cjs` 对 3000 执行真实页面冒烟。
