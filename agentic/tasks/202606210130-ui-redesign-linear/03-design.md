# 03 方案设计

## 设计语言一句话定位

**「Linear 同款工程师工具美学」：纯白工作区 + 中性冷灰阶 + 单一靛蓝强调色（#5E6AD2），1px 细边框承担分隔、阴影极轻，紧凑高密度，键盘优先（⌘K 命令面板），克制而精确。**

## 设计系统决策（沿用上一轮 + 本轮收口）

### 色板（hex / HSL）
- 强调色：靛蓝 `#5E6AD2`（`--primary 231 56% 60%`），`brand-50..900` 单色阶供 tint 使用（`brand-50 #eef0fb`、`brand-600 #4f5bc0`、`brand-700 #4248a3`）。
- 中性：背景纯白 `#fff`；前景近黑偏冷 `#181b21`；次要文字 `#6b7280`；边框 `#e4e7ec`；hover 底 `secondary #f2f4f7`；选中/active 底 `accent #eef0fb`（浅靛蓝染）。
- 语义：error 红、success 绿/emerald、warning 黄（仅作状态语义，不作基调）。
- 暖色基调一律不入界面（品牌 logo / Cody 吉祥物属品牌资产，例外保留）。

### 字体
- `Inter`（正文/导航/UI），CJK 由 `Noto Sans SC` fallback；图谱模块 serif 不变。

### 间距 / 圆角 / 阴影
- 圆角：默认 `--radius 0.5rem`（8px）；卡片统一 `rounded-[10px]`；浮层 `rounded-[12px]`；chip `rounded-md/full`。
- 阴影：`shadow-hf`（极轻 + 1px ring）；hover `shadow-linear-md`；浮层 `shadow-linear-pop`。
- 高密度：navbar `h-14`；列表行 `linear-row`（1px 分隔 + hover 浅染）。

### 组件规范（utility 固化在 globals.css）
- `.nav-item` / `.nav-item-active`、`.linear-card`、`.linear-row`、`.kbd-light`、`.hf-card`、`.hf-section-title`。

## 实施切片（垂直切片，按影响面从大到小）

- **切片 0（外壳，影响全站）**：wire `CommandPaletteProvider` 入 `(dashboard)/layout.tsx`；`top-navbar` Linear 化（`h-14`、靛蓝 active pill、⌘K 触发 pill、头像 amber→靛蓝、border-border + backdrop-blur）。
- **切片 1（品牌面）**：landing（amber→靛蓝、能力胶囊靛蓝、module 卡 `hf-card`、descriptor 冷渐变）；login/register（去 amber 渐变底 → bg-background、prefill hint 靛蓝、链接靛蓝、卡片 `rounded-[12px]` + `shadow-linear-md`）。
- **切片 2（核心内容页，派 3 个 sonnet subagent 并行，互不重叠文件）**：
  - A：codeset detail + analysis + insights。
  - B：codesets list + market + skills。
  - C：tasks 全家 + files 外层 chrome（不碰 Monaco/图谱/表格内核）。
  - 每个 subagent 仅改呈现层（className/结构/静态文案），不碰数据/逻辑/路由/props，清除装饰暖色保留语义色，收紧圆角与密度。
- **切片 3（修正）**：Cody 吉祥物栖木几何冲突——主导航恢复右对齐（`ml-auto`），左区留给 fixed 栖木（`left:210`），避免遮挡首个导航项。

## graph/map 约束落地

deck.gl / canvas 渲染当黑盒不动；仅靠语义 token 让其周边 chrome（工具栏/图例/控件）继承 Linear 浅色。

## 兼容性 / 回滚

- 仅改呈现层，数据层与路由不变 → 行为对等。
- 回滚：worktree 内 `git checkout` 相关文件即可；部署回滚 `docker rm -f csui-frontend-linear`。

## 验证方案

- `npm run build` 零报错 → `docker build`（build-arg 8085）→ `docker run`（:3011，网络 `csui_csui`）。
- `frontend-verify`（puppeteer）打 `:3011`：12 核心页 + draw + 命令面板逐个截图，量 navbar / palette 几何，console error 门禁。
