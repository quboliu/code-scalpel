# UI 设计图 → 前端像素级复刻 · 实战 playbook

> 来源:`agentic/tasks/202606060048-homepage-redesign` 中对 `mockups/v2/anatomy.png`(「CODE DISSECTED · 代码地层」section)的复刻。
> 这一个 section 我们人在环里磕了 **~25 轮**才对齐,本文把过程、最终效果、以及「**怎样更高效地把 UI 描述给 LLM、让它一次性对齐认知并还原**」沉淀下来,供以后所有「设计图→前端」任务复用。
> 配套 skill:`.agents/skills/ui-replicate/SKILL.md`(本文是它的知识底座)。

---

## 一、案例:anatomy.png 原图 vs 最终实现

### 1.1 原图(`mockups/v2/anatomy.png`,GPT-Image2 生成,1536×1024)
一张商业落地页 hero。结构:
- **顶部浮动黑色圆角导航栏**:金色刀锋 logo + `SCALPEL` + Product/Solutions/Resources/Pricing/Docs + GitHub/Sign in/白色 `Get Started →`。
- **左栏巨标题**:红竖条 eyebrow `PRECISE BY DESIGN` + 四行厚体大写 `CODE / DISSECTED. / MEANING / REVEALED.` + 一段灰正文。
- **右栏核心视觉「被手术刀切开的代码地层」**:一块代码被水平切成 **4 层剖片**自上而下叠放——① 源码板(带颗粒切面)② AST 语法树 ③ Call Graph ④ Dataflow;一道红色激光切线横贯;每层右侧有 `AST/CALL GRAPH/DATAFLOW` 标注。手绘草图质感(类 Excalidraw)。
- **底部三张能力卡**:Understand / Evaluate / Generate,细线图标 + 标题 + 描述。

### 1.2 最终实现(`mockups/v2/anatomy-app/`)
- **技术栈**:Vite + React + TS + **rough.js**(Excalidraw 底层手绘引擎)+ 内联 SVG。
- 整个右侧「代码地层」是**一个内联 SVG**,四层切片从**统一几何**派生:每片是**梯形**(顶窄底宽,内收量 = 同一 `SLANT` × 片高 → 各片**斜边平行**=平行/斜投影,不是会聚透视),**底边等宽**,**叠压**(上片盖住下片顶部空白),下三片底角做**收口圆角磨损**(厚度缎带 U 形闭合轮廓、并入边线,不是断口)。
- 源码块:窄一点 + 也是梯形(slant 略大)+ **代码文字 skewX 与左斜边平行**;源码切面用 `feTurbulence` 颗粒 + 硬断线。
- 激光线 + 星芒爆点;rough.js 给所有切片轮廓/节点框手绘描边;底部三卡细线图标。
- 最终 codex 图生文评审:总体相似度 **9.1/10「可交付」**(导航 9.3 · Hero 9.1 · 中央 Anatomy 9.0 · 三卡 8.9)。

### 1.3 这一个 section 为什么磕了 25 轮
**几何/空间关系**(透视、斜边方向、叠压、台阶、圆角的 3D 收口)几乎**无法靠纯文字一次说清**。文字里的「斜」「往里收」「阶梯」「等宽」「平行」在 LLM 脑子里和用户脑子里经常对不上。绝大多数返工都在这类几何描述的来回。

---

## 二、怎样更高效地把 UI 描述给 LLM(核心方法论)

### 0. 一句话总纲
**结构/文案/配色 → 用文字+坐标表;几何/空间/姿态 → 用「ASCII 走向图 + 二选一确认」先对齐再写代码;视觉穿帮 → 让会图生文的模型(codex/GPT-Image 同源)诊断。**

### 1. 先落「像素级 prompt」,带坐标系(对结构/文案/配色极其有效)
- **定一个基准画布**(如 `1536×1024`),**一切坐标都在此坐标系**,落地时整体等比缩放。
- **元素位置总表**:每个元素 `x:a–b / y:c–d / cx,cy`,加 ±1.5% 容差,并强调「相邻元素的相对关系(对齐、谁比谁宽/高)优先于绝对值」。
- **设计 token 表**:颜色/字重/圆角/字距,命名化。
- 文案**一字不差**贴进 prompt。
- 参考 `mockups/v2/*-frontend-replication.prompt.md` 的写法。
> 这部分 LLM 一次就能对得很准。**别在这里反复**。

### 2. 几何/空间类需求:别用纯文字,用 ASCII + 二选一(最大教训)
纯文字描述 3D/透视/叠放,LLM 和人各自脑补、必然对不上。高效做法:
1. **先画 ASCII「走向图」**把你理解的几何画出来(俯视/侧视/正视、谁压谁、边怎么斜),问用户「对不对」。
2. 给**互斥的候选**让用户**二选一**(A:严格等宽侧边竖直 / B:近似等宽+轻微透视…),而不是开放式问。
3. 用户拍板后再写代码。**一次 ASCII 确认 ≈ 省 3–5 轮返工。**
- 典型对齐过的概念:`透视会聚 vs 平行/斜投影`、`上窄下宽 vs 等宽`、`阶梯由平移造成 vs 由梯形内收造成`、`顶面圆角 vs 整块带厚度的圆角收口`。

### 3. 实现-截图-自比 闭环(每一轮都要)
- 改完**部署到真实端口**,用 puppeteer/chromium **截图**(见 `frontend-verify` skill / 一个 `shot.cjs`)。
- 用 ImageMagick `convert -crop … -append` 把**原图与实现裁同一区域上下拼**,一眼看差距。
- console error 当门禁(有错退非零)。
- **绝不靠"看着像"**,靠截图同框对照。

### 4. 视觉穿帮:让"会图生文"的模型来诊断(关键加速器)
- 原图常由 GPT-Image2 生成 → **让 codex(同源图像理解)看「原图 + 我的实现截图」**,逐区域打分、列 gap、指出**具体是哪几条边/哪个图层叠出来的穿帮**。
- 命令:`codex exec --skip-git-repo-check -i 原图.png -i 实现截图.png < prompt.txt`(**prompt 走 stdin**,不要位置参数 + `</dev/null`,会被当空)。
- 让它「只诊断+给修法,别写整段代码」,主程(Claude)把关对错——codex 也会**误判尺寸**(两图缩放不同)或**给与硬约束冲突的建议**,不能盲从。
- 实例:rough.js 圆角「胶带脱落感」,codex 一眼指出是「缎带上沿被独立描边 + 端面多重描边互相穿插」,据此改成「缎带纯填充不描轮廓 + 只描收口 U 形下沿」即修复。

### 5. 机器评分会饱和,最终验收靠人
codex 给到 88「可交付」时用户仍判 5–6 分。**机器评审用来快速收敛大方向,几何/质感的最后一公里仍需人 + 截图同框**。

---

## 三、技术选型沉淀(可直接复用)

| 需求 | 选型 | 要点 |
|---|---|---|
| 手绘/草图质感(Excalidraw 风) | **rough.js**(`rough.generator().toPaths`) | 别用平滑 bezier 模拟;它就是 Excalidraw 的底层。不上 Excalidraw/tldraw MCP(难像素定位、难融整页) |
| 图表/剖面/节点图 | **内联 SVG**(按基准坐标系 viewBox) | 坐标直接搬 prompt 的坐标表;文字用 SVG `<text>`(矢量、缩放清晰) |
| 颗粒/材质切面 | SVG `feTurbulence`(fractalNoise 细噪 + turbulence 粗颗粒叠加) | 比纯灰块像材料 |
| 「剖面/切片/叠层」立体 | **优先 SVG 内把几何画成梯形/斜投影**;CSS `perspective+rotateX` 仅用于「整组轻俯视」 | **会聚透视会破坏「斜边平行」**;要平行就别用 CSS perspective,把斜投影烘焙进 polygon 坐标 |
| 等宽+斜边平行的多层切片 | 每片梯形,`inset = SLANT × 片高`(正比片高 → 斜率相同 = 平行);底边统一 x0/x1 | 见 anatomy-app `buildSlab` |
| 带厚度的圆角磨损角 | 顶面圆角 + **厚度缎带 U 形闭合轮廓**(两端收口接顶面圆角端点,底角 Q 磨圆);缎带**纯填充不描整圈轮廓**,顶面盖其上沿 | 否则圆角处缎带尖角外露 = 「胶带脱落感」 |
| 内容随斜面倾斜 | 对该内容 group 套 `skewX`(竖向笔画与斜边平行),pivot 在内容中心 | 注意别把内容推出片外(配合加宽/右移) |
| 轻投影 | `drop-shadow(0 5px 6px /0.06–0.08)`,**禁**重 box-shadow(否则像网页卡片) | 阴影服从线稿,不喧宾夺主 |

### 常见穿帮 → 修法速查
- **越往下越宽像不同大小的卡片** → 四片物理等宽 + 透视/梯形产生的"窄"只是斜投影,别用线性改宽度。
- **侧边显歪不竖直** → CSS perspective/rotateX 会让竖边会聚;去掉它、用平行斜投影。
- **圆角处"胶带脱落"** → 厚度带跟随圆角收口(U 形闭合),不双描上沿。
- **底层叠块吃掉下面的三卡** → 收透视 + 三卡 margin-top 留白 + 叠块只轻压卡片上方。
- **funnel/广角畸变** → perspective 太近,调远 + rotateX 收一档。

---

## 四、流程总览(SOP)

1. **看图 + 读已有 prompt**;补「像素级 prompt(坐标系+位置表+token+文案)」。
2. **搭最小前端**(Vite+React+TS;手绘用 rough.js;图用内联 SVG)。
3. **几何/空间先用 ASCII 走向图 + 二选一**和用户对齐,再写。
4. **实现 → 部署端口 → 截图 → 与原图同框对照**;console error 门禁。
5. **codex 图生文诊断**穿帮,主程把关后据其修法改。
6. 多轮收敛;**机器评分收大方向,人验收最后一公里**。
7. 闭环:落 `05-delivery.md` + 效果图 + 同框对照图。

---

## 关联
- 复盘(codex 评审轨迹):`docs/lessons/ui-replication-codex-image-review.md`
- 像素级 prompt 范例:`mockups/v2/*-frontend-replication.prompt.md`
- 参考实现:`mockups/v2/anatomy-app/`(`buildSlab`/`SlabFace`/`sketch.tsx`)
- skill:`.agents/skills/ui-replicate/SKILL.md`
