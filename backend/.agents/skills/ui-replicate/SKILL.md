---
name: ui-replicate
description: 把一张 UI 设计图(尤其 GPT-Image/Midjourney 生成的落地页/section 效果图)像素级复刻成可运行前端。给定设计图(+可选的像素级 prompt),产出 Vite+React+TS 实现:手绘质感用 rough.js、图表/剖面用内联 SVG、几何先用 ASCII 走向图对齐、每轮截图与原图同框对照、视觉穿帮让 codex 图生文诊断。当用户说"照这张图做前端 / 复刻这个 UI / 把设计稿实现出来 / replicate this design / 还原这个 section"时调用。
---

# ui-replicate

把**设计图 → 可运行前端**的像素级复刻固化流程。知识底座见
`docs/lessons/ui-image-to-frontend-replication-playbook.md`(必读,本 skill 是它的操作壳)。

## 何时用
用户给一张/多张 UI 效果图,要求做出对应前端(整页或某个 section),并尽量**高保真还原**。

## 核心原则(违反必返工)
1. **结构/文案/配色** → 先落「像素级 prompt」(基准画布坐标系 + 元素位置总表 + token 表 + 一字不差文案)。这类 LLM 一次就准,别反复。
2. **几何/空间/姿态(透视、斜边、叠层、台阶、圆角 3D 收口)** → **绝不靠纯文字**。先画 **ASCII 走向图** + 给**互斥候选让用户二选一**,拍板后再写代码。一次 ASCII 确认 ≈ 省 3–5 轮。(若是 AFK/无人确认模式,就在实现里挑最贴原图的几何,并在交付里把"几何判断点"列清供复核。)
3. **每轮:实现 → 部署端口 → 截图 → 与原图同框对照**。`console error` 当门禁。绝不靠"看着像"。
4. **视觉穿帮** → 让 **codex 图生文**(与 GPT-Image 同源)看「原图+实现截图」诊断,主程把关后据其修法改(codex 会误判尺寸/给违反硬约束的建议,不盲从)。
5. **机器评分会饱和**(codex 88「可交付」≠ 人满意);大方向用机器收敛,最后一公里靠人 + 截图。

## 技术选型(默认)
- Vite + React + TS。手绘/草图质感 → **rough.js**(`rough.generator().toPaths`,Excalidraw 底层;不上 Excalidraw/tldraw MCP)。
- 图表/剖面/节点图 → **内联 SVG**,viewBox 直接用 prompt 的基准坐标系;文字用 SVG `<text>`。
- 颗粒/材质 → SVG `feTurbulence`。轻投影 `drop-shadow(0 5px 6px /0.07)`,**禁**重 box-shadow。
- 「剖面/切片/叠层」立体:**把斜投影烘焙进 polygon 坐标**(梯形/平行斜边),CSS `perspective+rotateX` 仅用于整组轻俯视;**要"斜边平行"就别用 CSS 会聚透视**。
- 带厚度的圆角磨损角:顶面圆角 + 厚度缎带 **U 形闭合轮廓收口**(两端接顶面圆角端点、底角 Q 磨圆),缎带**纯填充不描整圈轮廓**,顶面盖其上沿——否则"胶带脱落感"。
- 参考实现:`mockups/v2/anatomy-app/`(`buildSlab`/`SlabFace`/`src/sketch.tsx`)。

## 标准动作(SOP)
1. 看图;读同目录已有的 `*-frontend-replication.prompt.md`;缺则补像素级 prompt。
2. 搭最小 Vite 应用(可参考/复制 `mockups/v2/anatomy-app/` 的脚手架 + `src/sketch.tsx`)。
3. 几何/空间先 ASCII 对齐(或 AFK 自决并记录判断点)。
4. 跑 dev/preview(选个不冲突的端口),**截图**:
   `node <skilldir>/shot.cjs <url> /tmp/x.png 1536 ".nav,.hero,.cards"`
5. **同框对照**:`bash <skilldir>/compare.sh <设计原图.png> /tmp/x.png /tmp/cmp.png [区域裁切]`,Read 看 `/tmp/cmp.png`。
6. **codex 诊断**(穿帮/质感不到位时):
   ```
   codex exec --skip-git-repo-check -i 原图.png -i 实现截图.png < /tmp/prompt.txt
   # prompt 走 stdin(别用位置参数+</dev/null);要它"只诊断+给修法,别写整段代码"
   ```
   主程把关 codex 意见对错后再改。
7. 多轮收敛;`npm run build` 必须过(tsc + vite);收尾产出效果图 + 同框对照图 + `05-delivery.md`。

## 多 section 整页
一个版本目录(如 `mockups/v3/`)通常有多张 section 图(hero/map/pillars/features/...)+ 各自 prompt。**逐个 section 实现,再纵向拼成一个落地页**(一个 app、一个滚动页),共用导航/配色 token。section 间留白与对齐参考各图。

## 自检清单
- [ ] 结构/文案/配色按坐标表对齐,文案一字不差。
- [ ] 几何/空间姿态与原图一致(若涉透视/叠层,已 ASCII 确认或记录判断点)。
- [ ] 已截图 + 与原图同框对照,console error = 0,`npm run build` 过。
- [ ] 穿帮处已用 codex 诊断并修;轻投影非重 box-shadow;手绘用 rough.js 非平滑 bezier。
- [ ] 产出效果图 + 同框对照图 + 简短交付说明。
