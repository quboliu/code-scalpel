# 01 需求分析 —— 主页字体与标语润色

## 背景

用户要求润色优化主页（http://192.168.67.3:3000/ 根路由 `/`），并征询对**字体**与**各种标语/文案**的优化建议。经截图 + DOM 量测分析后，与用户锁定两个方向：

- **字体方向**：换 Inter + 修伪粗 + 配对中文（对齐此前 ui-premium 已锁的 Inter 决策）
- **文案尺度**：修硬伤 + 宣言（manifesto）/ kicker（brandDescriptor）重写

## 目标

1. 消除 Hero 大标题的**浏览器伪粗**（faux-bold）质量缺陷——英文与中文都要落到真字重。
2. 正文/UI 字体从 Source Sans Pro 切换到 **Inter**，并显式配对中文 Noto Sans SC，形成统一视觉系统。
3. 修复文案硬伤：
   - 中文 Hero 描述里的中英混搭「重新 cover 住」。
   - Hero stat「Go / Java / Rust」只列 3 种、实际支持 8 种语言的事实性矮化。
4. 重写宣言（The Problem / The Fix）与 kicker（brandDescriptor）：从"借用的外部哲学口号"改为**接到本产品价值**的原创表述。

## 非目标

- 不改导航文案（Market→广场、SKILL集 中英混排）、模块名（Tack）、模块卡片描述。
- 不动布局/配色/组件结构、不改 Hero 解剖图（AnatomyDiagram）。
- 不清理死字符串 `home.kicker`/`home.heroTitle`（确认未渲染，但删 i18n key 有动态引用风险，仅记录不动）。

## 用户故事

- 作为访客，我打开主页时，Hero 大标题（中/英）应当是清晰锐利的真字重，而非笔画发虚的合成粗体。
- 作为中文访客，我读到的 Hero 描述应当是通顺中文，不夹生硬的英文单词。
- 作为潜在用户，我从宣言里应当看懂"这个产品到底解决什么、怎么解决"，而不是一句抽象口号。
- 作为评估者，我看到的支持语言数应当如实反映产品能力（8 种），而非自我矮化为 3 种。

## 输入输出

- 输入：现有主页组件 `web/app/src/app/page.tsx`、文案 `web/app/src/lib/i18n.tsx`、字体配置（layout/tailwind/globals.css）。
- 输出：切换 Inter 后的字体栈、修正后的真字重 Hero、重写后的中英双语文案、修正后的 stat。

## 影响范围

- `web/app/src/app/layout.tsx`（字体 import）
- `web/app/tailwind.config.js`（fontFamily.sans）
- `web/app/src/app/globals.css`（3 处 font-family + --font-nav）
- `web/app/src/app/page.tsx`（stat 值）
- `web/app/src/lib/i18n.tsx`（EN/ZH 文案）
- `web/app/package.json` + `package-lock.json`（加 @fontsource-variable/inter，去 source-sans-pro）

## 约束

- 文档新加坡中文；commit 正文中文。
- 字体自托管走 @fontsource（沿用项目约定，不用 CDN/next-font，避免离线渲染坑）。
- 落地页基调亮色不变。
- 改完必须 build 部署到 live :3000 并做症状级验证（puppeteer 截图 + 量字重）。

## 风险

- Inter 包需联网安装；Docker build 阶段也需拉包（现有 build 已能拉 @fontsource/*，风险低）。
- CJK 真 800 字重靠 @fontsource/noto-sans-sc 懒加载（unicode-range 分片，只拉用到的字形子集），CSS 规则膨胀但网络成本可忽略。
- 文案重写属主观，已与用户锁定尺度；最终以 live 截图给用户验收。

## 验收

- Hero 标题计算字重 = 真字重且字体族命中 Inter / Noto Sans SC（DOM 量测，非"看着像"）。
- 中文 Hero 描述无「cover」等中英混搭。
- 宣言 The Fix 文案出现产品动作（解剖/地图/掌控复杂度）。
- stat 语言数如实反映 8 种。
- console error = 0；live :3000 截图（中/英）通过用户验收。
