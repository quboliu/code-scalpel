# 05 交付总结与闭环

## 任务

主页（/）字体与标语润色。用户锁定方向：字体 = 换 Inter + 修伪粗 + 配对中文；文案 = 修硬伤 + 宣言/kicker 重写。

## 变更说明

### 字体（根除伪粗 + 现代化）

- 正文/UI/Hero 拉丁字体 **Source Sans Pro → Inter Variable**（可变字体，100–900 真字重）。
- 中文补 **Noto Sans SC 700 + 800** import，Hero 800 中文落到真字形。
- 去除 Source Sans Pro（import + dep + 3 处 font stack 全清，无兼容垫片）。
- 改动文件：`layout.tsx`、`tailwind.config.js`、`globals.css`(×3)、`package.json` / `package-lock.json`。

### 文案（EN + ZH 对齐）

| 项 | 改动 |
| --- | --- |
| ZH 描述硬伤 | 「重新 **cover 住**」中英混搭 → 「重新追上机器生成的速度」 |
| kicker（brandDescriptor） | EN「Dissect any codebase, precisely.」/ ZH「精准解剖你的代码库」（动词开头） |
| 宣言 Problem | 去外部 manifesto 原话，改原创、接产品语境（中英） |
| 宣言 Fix | 从抽象口号「认真对待代码设计」→ 落到产品动作「解剖成可读地图·调用/依赖/影响范围·掌控复杂度」（中英）|
| stat 语言数 | 事实校准：硬编码「Go / Java / Rust」(3) → i18n「Go · Rust · Python +5 / 等 8 种」(实际支持 8 种) |
| 改动文件 | `i18n.tsx`（EN/ZH 各 4 处 + 新增 languagesValue）、`page.tsx`（stat 值改走 t()） |

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| Hero 中英 800 真字重（伪粗根除） | ✅ document.fonts.check 双 true |
| Hero 字体命中 Inter | ✅ computed fontFamily |
| ZH 描述去中英混搭 | ✅ DOM hasCover:false |
| 宣言 Fix 接产品 | ✅ 含解剖/地图/掌控复杂度 |
| stat 如实 8 种 | ✅ |
| console error 门禁 | ✅ 0 |
| 已部署 live :3000 | ✅ |

## 已完成项

- 字体切换 + 伪粗修复 + CJK 配对，已 build 部署 live 并 DOM 验证。
- 文案六类改动落地并 DOM 验证。
- 5 份文档 + commands 落盘。

## 未完成 / 待用户拍板

- **文案为主观项**：宣言/kicker/stat 的措辞需用户在 live（中/英）核一眼是否合口味，可微调。
- **git commit/push 待用户确认**：改动已 live，但未提交。本机工作树另有大量无关 dirty 文件，提交时仅 scope 本任务文件（web/app 5 文件 + package*.json + 本任务目录）；建议 commit 前先 branch。
- **范围外、仅记录不做**（用户未要求）：导航 Market→广场 / SKILL集 中英混排 / codeset 黑话 / Tack 模块名不透明 / 死字符串 `home.kicker`·`home.heroTitle`（确认未渲染）。

## 回滚

- 单 commit `git revert` 即可；字体回退则恢复 source-sans-pro import + dep。

---

## Round 2（用户二轮反馈：按钮去金 / Hero 重写 / 导航对称 / 宣言呈现）

### 变更

| 项 | 改动 | 文件 |
| --- | --- | --- |
| 按钮金→黑 + 去"金为核心主题色" | 光主题 `--primary` 鹅黄 `47 100% 55%`→黑 `0 0% 9%`（前景白）；暗主题主色去金改中性反相（亮按钮）；`--ring` 去金；hero 品牌分隔线 amber→中性 | `globals.css`、`page.tsx` |
| Hero 中文重写（非直译，诗排版） | `代码，被解剖/意义，被显现` → **`机器写得越快，/ 人越要读得懂。`**（机器写 vs 人读的对仗，去"被"被动）；排版 locale-aware：中文去 uppercase、负字距→ +0.04em、行距 0.95→1.28、字重 800→700、字号 52px | `i18n.tsx`、`page.tsx` |
| 导航线对称 | 鹦鹉固定在 `PERCH.left=210`，线原埋进鹦鹉（line 218，L 侧 20px）；logo 容器 `lg:pr-4`→`lg:pr-1`，线移到 206 → 两侧 8px/9px 对称 | `top-navbar.tsx` |
| 宣言呈现重做（文案不动） | 眉标加左右短线；问题卡 = 白底 + 玫红左切边（临床克制）；解法卡 = **高对比黑卡 + 翠绿 accent**（答案抬起强调）；箭头黑圆；section 底色去绿调改中性 | `page.tsx` |
| 背景"偏黄" | 实测纯白（rgb 255,255,255），**无改动**，已向用户说明矛盾 | —— |
| 用户头像去金 | 登录态右上角头像原是金色渐变圆 `bg-gradient-to-br from-yellow-400 to-amber-500`（硬编码，故 token 改色没覆盖到）→ 改 `bg-neutral-900` 黑圆白字 "P"；用户原话"金底"判为"黑底"笔误（前句"也不要用金色"+整体去金方向），已实测 `rgb(23,23,23)` | `top-navbar.tsx` ×2 |
| Cody 鹦鹉吉祥物精修（形象+动画） | 原 SVG 单眼"独眼脸"、扁平无层次、尾短、头≈身、动画自承占位级。重写 `CodyParrot.tsx`（**保留全部动画 rig 与四状态**）：双眼+catchlight（修独眼）、黄脸罩+绿冠、浅腹高光+上背暗弧做伪立体、加长收尖尾+蓝羽尖、虎皮鹦鹉鳞翼纹+喉斑、颊斑随状态变色保留；动画加"呼吸"起伏 + idle/thinking 改双眨眼。DPR6 复看显著改善，console 0，rig 完好 | `CodyParrot.tsx` 全文 |

### 验收（live :3000 量测）

| 项 | 结果 |
| --- | --- |
| 主 CTA 背景 | `rgb(23,23,23)` 黑 + 白字 `rgb(250,250,250)` ✅ |
| 导航 L→线 / 线→鹦鹉 | 8px / 9px 对称 ✅（原 20 / ~0）|
| ZH hero 字重/排版 | weight 700 真字重(notoReal=true)、textTransform none、letter-spacing +2.08px ✅ |
| 宣言呈现 | 白问题卡 + 黑解法卡，视觉故事成立 ✅ |
| console error | 0 ✅ |

### 已知 / 留待

- **金色 cursive 字标 PNG（logo）仍是金色**：CSS 改不到，需换新素材；本轮只去了 CSS 层金色。
- **暗主题主色已改（金→白反相），但仅在亮色首页验证**；若用暗色模式需另验。
- **图谱模块 dark-luxury 主题金棕（#d4a574）保留**：是独立刻意美学，非主 UI 核心色，用户未要求动。
- **EN hero 保持 `Code Dissected. / Meaning Revealed.`**：用户只改中文；如需 EN 对齐新调性可另说。
- git 仍未 commit（两轮改动累积），待用户对二轮效果验收后一起提交。
