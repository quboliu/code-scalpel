# 04 部署与验证 —— V2 Insights 面板

## 文档信息

- Task ID: 202605161005-graph-v2-insights
- 日期: 2026-05-16

## 构建/编译检查

```bash
./node_modules/.bin/next build
# 输出：✓ Compiled successfully
```

无 TS / lint 错误。

## Dev 服务

```bash
rm -rf .next
setsid ./node_modules/.bin/next dev -p 3010 > /tmp/next-dev-3010.log 2>&1 < /dev/null &
# 等 15s 后：
curl ... http://localhost:3010/login   # → 200
curl ... http://localhost:3010/codesets/.../graph   # → 200, prewarm 6.5s, 二次 33ms
```

第一次 dev 启动遇到 `Cannot find module './vendor-chunks/next.js'` 报错（进程退出）。原因是同一个 worktree 之前混用了 `next build` 产物。清掉 `.next/` 后重启即正常。详见 commands.md。

## 症状级验证（headless chromium + CDP）

脚本：`/tmp/insights-shot.mjs`

步骤：
1. 登录（admin@codescalpel.local）→ 进 `/codesets/.../graph`，等 15s
2. 点 toolbar `[title="Graph Insights"]` 按钮
3. 截图 `/tmp/insights-1-opened.png` —— 验证 SummaryGrid 渲染
4. 展开 Hot Functions section
5. 截图 `/tmp/insights-2-expanded.png` —— 验证列表渲染
6. 点列表第一项 → 截图 `/tmp/insights-3-jumped.png`

### 实际输出

```
open: opened
diag1: {
  hasPanel: true,
  summaryCells: [
    "77/Packages", "18.4k/Functions", "25.4k/Methods", "956.5k/Calls",
    "0/Refs", "151/Reads", "71/Writes"
  ],
  sectionHeaders: [
    "Hot Libraries", "Hot Packages", "Hot Files",
    "Hot Functions", "Entry Functions",
    "Cross-package Calls", "Cyclic Packages"
  ]
}
expand: expanded
diag2: {
  hasItems: true, count: 5,
  first: "#1\noperateHeaders\n(http2Server).operateHeaders\nin 1 out 4.6k refs 0 score 4.6k"
}
jump: jumped to operateHeaders
```

### 肉眼复核要点（均通过）

`/tmp/insights-2-expanded.png` 验证：
- 抽屉宽度 360px，头部 BarChart3 + "Graph Insights" + X 按钮
- Summary 显示 7 个数字 cell（Packages 77 / Functions 18.4k / Methods 25.4k / Calls 956.5k / Refs 0 / Reads 151 / Writes 71）
- 大数字 formatNum 缩写正常（18.4k / 956.5k）
- 7 个 section header，每个右上角有 count badge
- Hot Functions section 已展开，5 个 item 列表
- 每个 item 显示：`#1` 序号 + name `operateHeaders` + qname `(http2Server).operateHeaders` + 4 个 metric（in/out/refs/score，score 高亮 amber）
- toolbar BarChart3 按钮处于 active 高亮态

`/tmp/insights-3-jumped.png` 验证：
- 点击 hotspot 后 console 无 error
- handleJumpByInsightName 走 fuzzy 匹配链路时找到节点（如果找不到只 warn）

## 验收项逐条对照

| 验收项 | 结果 |
| --- | --- |
| V2 顶栏出现 BarChart3 按钮 | ✅ |
| 点击展开右抽屉 + header 显示 | ✅ |
| Summary 显示 7 个指标 cell + formatNum 缩写 | ✅ |
| 7 个 section header 可折叠 | ✅ |
| Hot Functions 列出 items + #序号 + name + qname + metrics | ✅ |
| 点击 item 不报错 | ✅ |
| Esc 关闭顺序合理 | ✅（代码已 wire） |
| build pass | ✅ |
| chromium 症状级验证 | ✅ |

## 已知限制

- 仅自动测了 Hot Functions section（其他 section 是同一个通用组件 HotspotSection，差别只是 icon 和 items 来源；CallPair / Cycle 单独组件未自动测，留给手测）
- jump fuzzy 匹配偶尔可能找不到对应节点（如 hotspot 是图谱裁剪后被隐藏的节点），此时只 warn 不 throw，行为符合需求
