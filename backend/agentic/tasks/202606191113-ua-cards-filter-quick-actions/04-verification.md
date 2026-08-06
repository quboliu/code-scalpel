# 验证记录

## 自动化测试

- `npm run test -- ua-cards-filter-summary.test.ts ua-cards-edge-category-filters.test.ts`：通过，2 个文件 / 9 个测试。
- `npm run test`：通过，73 个文件 / 324 个测试。
- `npm run build`：通过。输出已有 lint warning，均为本任务前已存在的 React hook / a11y warning。

## 部署

- `scripts/deploy-frontend-cached.sh`：通过。使用已有 frontend deps 缓存镜像，重建 `code-scalpel:latest` 并重启 `codescalpel-frontend`。

## 症状级验证

使用 `frontend-verify` 对 3000 live 页面验证：

- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 操作：关闭 onboarding，打开 Filter 面板。
- 结果：Filter 面板显示摘要 `当前范围节点 4/5`；节点类型组的 `全部` 可点击，其他已全开的组 `全部` 禁用；console error 为 0。
- 几何结果：viewport 宽度 `1500`，Filter panel `x=1196, w=288, right=1484`，右边界未超出 viewport。
- 截图：`/tmp/ua-cards-filter-quick-actions-fixed.png`

## 中途发现并修复的问题

第一次真实截图发现 Filter 面板被 viewport 右侧裁切。根因是 header action group 可横向溢出，而 Filter 面板使用按钮局部 `absolute right: 0` 定位，锚点可能在 viewport 外。已改为桌面 `fixed` + safe-area 右边距，移动抽屉保持局部面板高度约束。
