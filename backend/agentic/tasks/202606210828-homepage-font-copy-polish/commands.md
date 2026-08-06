# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | frontend-verify `/tmp/hp-shot.cjs` | 截图主页（EN）+ 量 Hero 字重，分析现状 | 成功，发现 Hero 800 但只载到 700 → 伪粗 |
| 2 | frontend-verify `/tmp/hp-zh.cjs` | 截图中文主页，看 CJK 渲染 | 成功，确认中英两套字未统一 |
| 3 | Read layout.tsx / tailwind.config.js | 核字体 import 与 font stack | 确认 Source Sans Pro 400/600/700、无 800 |
| 4 | rg / grep（i18n、globals、page、analyzer） | 定位文案、字体引用、支持语言 | i18n 行号、globals 3 处、`SupportedLanguages()` 8 种 |
| 5 | `pkg/analyzer/analyzer.go` 读 | 确认真实支持语言数 | Go/Java/Python/C/Cpp/Rust/TS/JS = 8 |
| 6 | `npm install @fontsource-variable/inter` | 装 Inter 可变字体 | 成功，family `'Inter Variable'`，wght 100-900 |
| 7 | `npm uninstall @fontsource/source-sans-pro` | 去旧字体 | 成功 |
| 8 | Edit ×6（layout/tailwind/globals×3/page） | 字体配置切换 | 成功 |
| 9 | Edit ×9（i18n EN 4 + ZH 4 + page 已计） | 文案改写 | 成功 |
| 10 | `docker compose up -d --build frontend` | 重建部署 live :3000 | 退出码 0，frontend 重建启动，栈 healthy |
| 11 | `curl --retry ... :3000` | 等前端就绪 | HTTP 200 |
| 12 | frontend-verify `/tmp/hp-verify.cjs` | 量字重 + document.fonts.check + 文案断言 + 截图 | interHas800/notoHas800 双 true；文案全命中；console 0 |
| 13 | frontend-verify `/tmp/hp-cover.cjs` | 排查 "cover" 误报 | 命中均为 aria-hidden 装饰层 recover，正文干净 |
| 14 | frontend-verify `/tmp/hp-manifesto.cjs` | 截重写后宣言（中/英） | 成功，Problem/Fix 两卡平衡 |
| —— | —— Round 2（按钮去金/Hero 重写/导航对称/宣言重做） —— | —— | —— |
| 15 | `/tmp/hp-bg.cjs` + ImageMagick 采样 | 实测背景色（排查"偏黄"） | body/main/采样点全 `rgb(255,255,255)` 纯白，唯一非白是冷灰 241,242,247 |
| 16 | grep --primary / Button / Cody PERCH | 定位金色 token、按钮变体、鹦鹉锚点 | `--primary:47 100% 55%`(光/暗各一)；`bg-primary`；`PERCH.left=210` |
| 17 | `/tmp/nav-measure.cjs` + `/tmp/nav-crop.cjs` | 量导航 brand/line/parrot 几何 + 裁剪 | brandRight 198 / line 218 / parrotSvg 215 → 线埋进鹦鹉，L 侧 20px 不对称 |
| 18 | Edit ×12（globals/page/i18n/navbar） | 按钮去金/Hero locale 排版/宣言重做/导航 pr | 成功 |
| 19 | `docker compose up -d --build frontend` | 重建部署 | 退出码 0 |
| 20 | `/tmp/hp-verify2.cjs` | 量按钮色/导航对称/Hero 字重排版 + 截图 | CTA `rgb(23,23,23)`；导航 8px/9px 对称；ZH hero 700 真字重 no-uppercase +2.08px；console 0 |
| 21 | `/tmp/avatar.cjs`（auth=token，凭证只走 shell） | 登录态定位用户头像 + 截图 | 找到右上角金色渐变圆 `from-yellow-400 to-amber-500` 白字 "P" |
| 22 | Edit top-navbar(×2) + 重建 + 复验 | 头像金渐变→黑 `bg-neutral-900` | 头像 bg `rgb(23,23,23)` 黑圆白 P，console 0 |
| —— | —— Round 3（Cody 鹦鹉吉祥物精修） —— | —— | —— |
| 23 | `/tmp/parrot-zoom.cjs`（DPR 6 裁剪）+ Read CodyParrot.tsx | 高倍看清现状鹦鹉 + 读全 SVG/动画 | 发现单眼"独眼"脸、扁平无层次、尾短、大头；动画注释自承"占位级" |
| 24 | Write CodyParrot.tsx 全文重写（保留动画 rig） | 双眼+高光/黄脸罩+绿冠/浅腹高光伪立体/加长蓝尖尾/鳞翼纹+喉斑/呼吸+双眨眼 | 重建部署，DPR6 复看显著改善；console 0；svg circles=12，rig 完好 |
