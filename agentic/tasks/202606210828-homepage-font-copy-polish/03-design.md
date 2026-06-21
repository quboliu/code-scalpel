# 03 方案设计 —— 主页字体与文案润色

## 一、字体方案

### 选型

- **拉丁正文/UI/Hero → Inter Variable**（`@fontsource-variable/inter`）。可变字体单文件覆盖 100–900 全字重，800 是真插值字重——**根除伪粗**，且小字更清晰、气质现代中性，对齐 ui-premium 已锁的 Inter 决策。
  - 候选对比：静态 `@fontsource/inter`（需逐档 import 400/500/600/700/800，多文件）vs 可变版（单文件、任意字重真值）→ 选可变版。
- **中文 → Noto Sans SC，补 import 700 + 800**。让 Hero 的 `font-extrabold`(800) 中文与任何 `font-bold`(700) 中文落到真字重。懒加载按 unicode-range 分片，只拉用到的字形。
- **等宽 Maple Mono 不动**。
- **去掉 Source Sans Pro**（import + dep + 3 处 font stack），干净 cutover，不留兼容垫片。

### Hero 字重决策

保留 `font-extrabold`(800) 不降级——这是设计原意（64px uppercase 需要力量感）。修复方式是"让 800 变真"，而非改弱。Inter Variable 给拉丁真 800，Noto Sans SC 800 给中文真 800。

### 变更点

| 文件 | 变更 |
| --- | --- |
| `package.json` | + `@fontsource-variable/inter`；− `@fontsource/source-sans-pro` |
| `layout.tsx` | import 改为 `@fontsource-variable/inter`；Noto Sans SC 补 `700.css`/`800.css`；去 source-sans-pro 三行 |
| `tailwind.config.js` | `fontFamily.sans` 首位 `"Inter Variable","Inter"` 替换 `"Source Sans Pro"`（CJK 回退链不变） |
| `globals.css:14,25,274` | 3 处 `"Source Sans Pro"` → `"Inter Variable","Inter"` |

## 二、文案方案（EN + ZH 对齐）

### brandDescriptor（kicker）—— 动词开头

- EN：`Precise, professional dissection of your codebase` → **`Dissect any codebase, precisely.`**
- ZH：`对代码仓库的精细专业解剖` → **`精准解剖你的代码库`**

### home.description（ZH）—— 修中英混搭 + 去重复

- ZH → **`AI 时代，Agent 生成代码的速度早已超越人类阅读。Code Scalpel 把任意代码库解剖成一张能读懂的地图，让人对代码的理解，重新追上机器生成的速度。`**
- EN 保留（`keeps pace` 表达正常）。

### manifesto The Problem —— 原创化、接产品语境

- EN → **`Agents write code far faster than anyone can read it. Codebases swell at unprecedented speed until no one can say how they work — and every change becomes a gamble.`**
- ZH → **`Agent 写代码的速度，早已甩开了人能读懂的速度。代码库以前所未有的速度膨胀，直到没人说得清它如何运转——改一行都像在赌。`**

### manifesto The Fix —— 落到本产品价值

- EN → **`Code Scalpel dissects any codebase into a readable map — calls, dependencies, and blast radius laid bare — so you understand it, change it with confidence, and keep complexity in check.`**
- ZH → **`Code Scalpel 把任意代码库解剖成一张能读懂的地图——调用、依赖、影响范围一目了然，让人重新看懂、敢改，掌控复杂度。`**

> 副作用（正向）：Fix 文案变长，与 Problem 卡片视觉更平衡（原 Problem 4 行 / Fix 1 行偏空）。

### stat 语言数 —— 事实校准

- 新增 i18n `home.stat.languagesValue`：EN `Go · Rust · Python +5` / ZH `Go · Rust · Python 等 8 种`。
- `page.tsx:51` value 由硬编码 `'Go / Java / Rust'` 改为 `t('home.stat.languagesValue')`。

## 三、实施切片（垂直）

1. 装/卸字体包（npm）。
2. 字体配置四改（layout / tailwind / globals×3）。
3. 文案六改（brandDescriptor×2 / description×1 / problem×2 / fix×2 / languagesValue 新增×2 / page.tsx stat×1）。
4. build → 部署 live :3000。
5. puppeteer 量字重 + 中英截图验收。

## 四、兼容性 / 回滚

- 纯前端展示层改动，无接口/数据/鉴权变更，非 P 级。
- 回滚：`git revert` 单 commit 即可；字体包回退则恢复 source-sans-pro import。

## 五、验证方案

- DOM 量测 Hero `h1` 的 `fontFamily` 命中 Inter（拉丁）/ Noto Sans SC（中文），`fontWeight=800` 且对应真字重已加载（检查 document.fonts 是否 load 了 800 master）。
- 中/英整页截图，肉眼核标题锐度 + 文案落地。
- console error 门禁 = 0。
- 交付前 live 截图给用户验收（文案主观项以用户拍板为准）。
