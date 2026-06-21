# 02 现状分析 —— 主页字体与文案

## 字体现状（已 DOM 量测）

| 用途 | 现状 | 来源 |
| --- | --- | --- |
| 正文/UI（拉丁） | Source Sans Pro 400/600/700 | `layout.tsx:2-4` import |
| 中文回退 | Noto Sans SC 400/500/600 | `layout.tsx:5-7` import |
| 等宽 | Maple Mono 400-700 | `layout.tsx:8-11` |
| font stack | `"Source Sans Pro" → … → "Noto Sans SC" …` | `tailwind.config.js:100-117` |
| body / --font-nav | 3 处硬写 "Source Sans Pro" | `globals.css:14,25,274` |

**关键缺陷（证据）**：`page.tsx:88` Hero 标题用 `font-extrabold`（= **800**），实测 `getComputedStyle` 返回 `fontWeight:800`、`fontFamily` 首位 Source Sans Pro；但 **800 字重未被 import**（只到 700），中文 Noto Sans SC 也只到 600 → 英文与中文 Hero 标题均为**浏览器合成伪粗**。64px 大字下英文描边发虚、密集中文笔画糊成一团。

`@fontsource/noto-sans-sc` 实际已落 100–900 全字重（node_modules 内 `700.css`/`800.css` 存在），只是 layout 没 import 700/800。

serif 栈（DM Serif Display + Noto Serif SC）已在 stack，但主页 Hero 未使用（留给 dark luxury theme）。

## 文案现状（i18n.tsx，EN ~397-423 / ZH ~1645-1671）

| key | 现状问题 |
| --- | --- |
| `home.description`（ZH 1647） | 「让人的理解速度，重新 **cover 住** 机器生成代码的速度」——中英混搭 + "速度…速度"重复 |
| `home.manifesto.problemBody`（408/1656） | 近似外部知名 manifesto 原话（agents/熵增/复杂），非原创、不差异化 |
| `home.manifesto.fixBody`（411/1659） | 「认真对待代码本身的设计 / caring about the design of the code」——是哲学口号，**未接产品**（地图/解剖/理解），且与外部原话高度重合 |
| `home.brandDescriptor`（400/1648） | 「对代码仓库的精细专业解剖」——名词短语像标签、两形容词叠用，不像标语 |
| `page.tsx:51` stats[0].value | 硬编码 `'Go / Java / Rust'`——只列 3 种 |

**事实校准**：`pkg/analyzer/analyzer.go:25` `SupportedLanguages()` = Go/Java/Python/C/C++/Rust/TypeScript/JavaScript = **8 种**。Java 仍在支持列表（此前"Java 剔除"指跨语言图谱质量，非移除支持）。故 stat 列 3 种属事实性矮化。

**死字符串**：`home.kicker`（397/1645）、`home.heroTitle`（398/1646）全仓库无组件引用（rg 仅命中 i18n 定义本身）。Hero 实际渲染的是 `home.brandDescriptor` + `home.anatomy.line1/line2`。用户口中的"kicker"= 视觉上 wordmark 旁的 `brandDescriptor`。

## 渲染调用链

`page.tsx` `<h1 className="… font-extrabold uppercase …">` → `t('home.anatomy.line1/line2')`；`brandDescriptor` 渲染为 wordmark 旁渐变文字（`page.tsx:76-86`）；stats 渲染于 `page.tsx:123-130`，值来自 `page.tsx:50-54` 硬编码数组。

## 工程约束

- 包管理 npm（`web/app/package-lock.json`）。
- Source Sans Pro 仅在 globals.css(3) + tailwind + layout import 出现，无组件硬编码 → 切换干净。
- 部署：main live 栈 :3000，`docker compose ... up -d --build frontend`。
