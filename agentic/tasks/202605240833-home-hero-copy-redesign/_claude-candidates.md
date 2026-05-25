# Claude 独立 5 套候选

> 在未读 codex / agy 输出前独立思考，每套走不同方向。

## 方案 1 — 反问钩子派
- kicker zh: 给复杂代码库的语义平台
- kicker en: Semantic platform for complex codebases
- title zh: 这次改动，会牵动多少代码？
- title en: How far does your next change reach?
- desc zh: Code Scalpel 把仓库变成可查询的语义图谱。改之前先看清影响，读代码不再靠 grep + 猜。
- desc en: Code Scalpel turns your repository into a queryable semantic graph. See impact before you change it. Read code without grep-and-guess.
- Why: 工程师一进站就被问到日常痛点，停留率高；反问也避免了"我们做了什么"的自卖自夸。

## 方案 2 — 极简动作派（Vercel 风）
- kicker zh: 代码语义工作台
- kicker en: A semantic workbench for code
- title zh: 上传 · 解读 · 演进。
- title en: Upload. Understand. Evolve.
- desc zh: 一次上传，自动展开成调用图、影响地图与架构文档。读、改、写代码都从同一份地图出发。
- desc en: Upload once. Get a call graph, an impact map, and architecture docs you can query. Read, change, and ship from one shared map.
- Why: 三动词节奏感强；与 Vercel 的 "Develop. Preview. Ship." 同源风骨。

## 方案 3 — 痛点共鸣派
- kicker zh: 给读代码的工程师而生
- kicker en: Made for engineers who read code
- title zh: 读懂陌生代码，不该靠通灵。
- title en: Reading unfamiliar code shouldn't be guesswork.
- desc zh: 让任意仓库可问可查。新人当周上手，老兵改前看清影响，架构师拿到能审的图。
- desc en: Make any codebase queryable. Onboard newcomers in days, validate changes before commit, and ground architecture decisions in evidence.
- Why: "通灵" / "guesswork" 戳破工程师的真实日常；三角色（新人 / 老兵 / 架构师）一句话覆盖三种 use case。

## 方案 4 — 产品定位派（Sourcegraph 风）
- kicker zh: 复杂代码库的语义层
- kicker en: The semantic layer for complex codebases
- title zh: 把仓库变成你能问的地图。
- title en: A map of your code, not just a search box.
- desc zh: Code Scalpel 自动解析多语言代码，沉淀调用、依赖与影响关系。改动前查影响，新人上手查全貌，架构演进有据可循。
- desc en: Code Scalpel indexes call graphs, dependencies, and impact across languages. Trace any change, onboard any engineer, justify any refactor.
- Why: title 短句反差（"map" vs "search box"）有记忆点；定位明确，给资深技术买家信号。

## 方案 5 — 反卖技术派 / 故事派
- kicker zh: 代码理解工程
- kicker en: Code understanding, engineered
- title zh: 比阅读代码更快，比猜测更准。
- title en: Faster than reading. More honest than guessing.
- desc zh: 上传仓库 5 分钟后，得到一份可问的代码地图：函数往哪调、改动会扫到哪、架构怎么演进——证据都在图里。
- desc en: Five minutes after upload, you have a queryable map: where functions go, what a change touches, how the architecture evolved—all backed by graph evidence.
- Why: "比 X 更 Y" 句式有比较感；具体时间数字（5 分钟）增加可信度。

## 我最推荐：方案 3（痛点共鸣派）

理由：
1. "通灵" 是中文母语工程师真实日常用词，比 "猜测" "看不清" 更有共鸣（英文 "guesswork" 同样地道）
2. desc 一句话覆盖三个角色 × 三个 use case，超越了原 desc 的"列名词卖技术"陷阱
