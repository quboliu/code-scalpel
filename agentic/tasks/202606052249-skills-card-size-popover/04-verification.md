# 部署与验证

task: 202606052249-skills-card-size-popover

## 构建/类型

- `npx tsc --noEmit`：0 error（全工程）。
- 改后无未用 import（ChevronDown/LayoutGrid/List/Check/Grid2x2 均在用）；
  删除了不再引用的 `SKILL_GRID_COLUMN_OPTIONS` 常量。
- `next lint` 工程未配 eslint config（交互式向导），跳过；以 tsc 为权威类型门禁。

## 症状级验证（puppeteer，真实渲染）

未动 live 容器（:3000 仍是旧构建）。起本地 `next dev -p 3300`，
`NEXT_PUBLIC_API_URL=http://localhost:8080` 打真实后端，走 demo admin 登录态。
（凭证只走 shell env，未 echo / 未落盘。）

| 验收点 | 证据 | 结果 |
| --- | --- | --- |
| 不再出现「N列」数字下拉 | /tmp/skills-default.png 截图 | ✓ 工具栏只剩 网格\|列表 + 卡片大小按钮 |
| 独立「卡片大小 · 大/中/小」按钮 | 截图 + trigger 文本 `卡片大小·大` | ✓ |
| popover 三档 + 密度缩略图 + 选中态 | MENU_ITEMS=["大每行3个","中每行4个","小每行5个"]；popover 截图见缩略图条数 3/4/5 + 大档打勾 | ✓ |
| 选「小」→ 5 列生效 | GRID_COLS_COUNT=5；gridTemplateColumns 5 段 | ✓ |
| 偏好持久化 | localStorage `{"mode":"grid","columns":5}`；reload 后 trigger 仍 `卡片大小·小` | ✓ |
| 列表模式禁用降透 | CARD_SIZE_BTN_IN_LIST={disabled:true,opacity:0.6,cursor:not-allowed}；list 截图按钮置灰 | ✓ |
| console error 门禁 | 交互流程 CONSOLE_ERRORS=0（首屏 1 条为 Next dev RSC 预取回退，与本改动无关） | ✓ |

## 结论

新「卡片大小」popover 控件在真实浏览器中功能与视觉均符合设计，零回归。
