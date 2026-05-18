# 01 需求分析 — Draw V3 dark mode polish

## 文档信息

- Task ID: `202605180848-draw-darkmode-polish`
- 级别: A 级（多元素视觉改动 + 需要逐项截图回归）
- 创建日期: 2026-05-18

## 一、需求背景

Draw V3 任务在 puppeteer smoke 中途发现 `.dark` 块漏写，紧急补了一版「shadcn dark default + 鹅黄品牌色」。这版能用但不完整，看 V3 任务 smoke 截图 `08-dark-mode.png` 可直接看到三个问题：

1. **层次缺失**：surface 三阶 `#0a0a0a / #141414 / #1f1f1f` 太接近，根本看不出来；`--border: 0 0% 18%`（#2e2e2e）在深背景下几乎看不到，按钮组 / 引擎选择 chip / AI 栏头 / Source 区都缺少视觉边界
2. **品牌色没显化**：active 状态的 chip（如 Drawio 引擎选中）只是淡灰背景，鹅黄品牌色 `--primary: 47 100% 55%` 只用在 `--ring` 上，UI 上几乎看不到品牌识别
3. **导航元素低对比**：「我的图集」按钮 / Pencil 按钮 / 主题切换按钮等次要导航元素是 `text-muted-foreground`，在 dark 下灰度太接近背景，hover 后才显化

用户决策：「保留纯黑底但加层次 + 品牌色强化」（不重新选调性）。

## 二、目标与非目标

### 目标

1. surface 三阶差距拉大到肉眼可分（≥ 12 灰度级差）
2. border 提亮（`18% → 22%` 或更亮），保证 `border-border/60` 仍可见
3. active state（如引擎选中 chip）显化品牌色背景（鹅黄 12% 透明 + foreground 鹅黄）
4. 次要导航文字（muted-foreground）提亮到 70%+，hover 时显化为 foreground
5. card 等扁平元素相对 background 必须有可感知的 elevation
6. 不破坏 light mode（不动 `:root`）；不影响 Graph 模块的 `[data-theme="dark-luxury"]` 子树
7. dark mode smoke 截图前后对比能明显看出 polish 效果

### 非目标

- 不换调性（保留纯黑 / 鹅黄品牌色）
- 不引入图标 / 动效 / 自定义字体
- 不动 light mode
- 不改 Graph dark-luxury
- 不引入新的 token（只调既有 token 值）

## 三、输入输出

- 输入：`web/app/src/app/globals.css` 的 `.dark { ... }` 块（行 199-240）
- 输出：调整后的 dark 块 + 截图前后对比

## 四、影响范围

| 范围 | 影响 |
| --- | --- |
| globals.css | 改 dark 块 token 值，不动 light 与 dark-luxury |
| 6 引擎渲染 | 不影响（SVG 通过容器拿不到 token，仅画布壳变）|
| 现有组件 | 因为只调 token 值，所有 `bg-card / border-border` 等 utilities 自动跟随 |
| dark mode 视觉 | 显著变化（这是任务目的）|
| light mode | 零影响 |

## 五、约束条件

- 必须保证 puppeteer smoke 31 项（含 dark mode 切换断言）和任务 2 saveas smoke 8 项全部不退化
- 必须保证「我的图集」按钮在 dark 下可识别为可点击
- 必须保证 SaveAsDialog（任务 2 新增）在 dark 下视觉自然
- 主题切换瞬间不能出现「白闪」或残留 light 颜色

## 六、风险点

- **对比度过强可能刺眼**：surface high 拉到 #242424 后，加上 border 提亮，部分用户可能觉得太「分块」→ 留可调余量，第一轮先调到 #1c1c1c / #262626 中间偏保守值
- **active state 鹅黄过抢**：12% 透明 + 文字鹅黄可能在小尺寸 chip 上看起来「灯泡」→ 用 hover ≠ active 区分浓度
- **图表 SVG 在加深的 card 上反差**：mermaid / plantuml 等渲染 SVG 默认黑线，背景从 #141414 → #1c1c1c 可能影响可读 → 截图复核
- **shadcn 第三方组件**：Dialog / Tooltip / Select 等用 `--popover / --background` token，本任务调值会一并影响

## 七、验收标准

| ID | 描述 | 证据 |
| --- | --- | --- |
| **D1** | dark mode 下 surface 三阶肉眼可分（高对低 ≥ 12 灰度级）| 前后截图对比 |
| **D2** | border 在 dark 下可见，按钮组 / chip 等有清晰边界 | screenshot |
| **D3** | active 状态显化鹅黄品牌色（背景 tint + 文字色）| screenshot 引擎 chip 选中态 |
| **D4** | 「我的图集」按钮在 dark 下可识别 | screenshot |
| **D5** | SaveAsDialog 在 dark 下视觉自然（不会和 backdrop 融为一体）| screenshot |
| **D6** | puppeteer 31 + 8 项 smoke 全绿，dark mode 切换断言仍通过 | results.json |
| **D7** | light mode 不受影响 | screenshot 切回 light |
| **D8** | 5 份文档 + commit + push | git log |
