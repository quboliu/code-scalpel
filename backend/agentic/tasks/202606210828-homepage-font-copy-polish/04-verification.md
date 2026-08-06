# 04 部署与验证

## 构建与部署

- 字体包：`npm install @fontsource-variable/inter`（5.2.8）+ `npm uninstall @fontsource/source-sans-pro`，package.json / package-lock.json 同步更新。
- 部署：`docker compose -f deployments/docker-compose.yml up -d --build frontend`，build 退出码 0，`codescalpel-frontend` 重建并启动，依赖栈全部 healthy。
- 目标：main live 栈 :3000（project=deployments）。

## 症状级验证（puppeteer 量 DOM，非"看着像"）

打真实 live `http://192.168.67.3:3000/`，auth:false（访客视角）。

### 字体 / 伪粗（核心缺陷修复）

| 断言 | 结果 |
| --- | --- |
| Hero `h1` computed fontFamily 首位 | `"Inter Variable", Inter, …`（原 Source Sans Pro）✓ |
| `document.fonts.check('800 64px "Inter Variable"')` | **true** → 拉丁 800 真字重，伪粗消除 ✓ |
| `document.fonts.check('700 64px "Inter Variable"')` | true ✓ |
| 中文切换后 `document.fonts.check('800 64px "Noto Sans SC"','代码意义')` | **true** → CJK 800 真字重，伪粗消除 ✓ |

> 备注：`notoHas700=false` 属预期——页面无 700 字重中文文本被渲染，故该 unicode-range 子集未触发懒加载；Hero 用的 800 已确实加载。

### 文案

| 断言 | 结果 |
| --- | --- |
| EN brandDescriptor | "Dissect any codebase, precisely." ✓ |
| EN Fix 含 "blast radius" | ✓ |
| EN stat 语言值 | "Go · Rust · Python +5" ✓ |
| ZH 描述去 "cover" | DOM 描述文本 `hasCover:false`，新文「重新追上机器生成的速度」✓ |
| ZH brandDescriptor「精准解剖你的代码库」 | ✓ |
| ZH Fix「掌控复杂度」 | ✓ |
| ZH stat「Go · Rust · Python 等 8 种」 | ✓ |

> 排雷：全页 innerText `includes('cover')` 初判为真，定位发现是装饰性 `code-ticker-row`（`aria-hidden`）里的关键词 `panic · re**cover** · error` 的子串误命中，与正文文案无关。已用 TreeWalker 定位三处全部命中 `aria-hidden` 装饰层，正文描述确认干净。

### 门禁

- console error = **0**（EN + ZH 三轮跑全 0）。

## 截图

- `/tmp/hp2-en.png` `/tmp/hp2-zh.png`：Hero（中/英），Inter 800 / Noto Sans SC 800 锐利。
- `/tmp/hp3-manifesto-en.png` `/tmp/hp3-manifesto-zh.png`：重写后宣言，Problem/Fix 两卡视觉平衡。

## 结论

字体伪粗缺陷已根除（中英双 800 真字重已加载证据确凿）；文案六项改动全部命中 DOM；console 门禁 0。文案主观项留用户 live 验收。
