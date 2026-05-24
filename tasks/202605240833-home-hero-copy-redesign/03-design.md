# 03 - 方案设计（hero 文案重设计）

- Task ID：202605240833-home-hero-copy-redesign
- 日期：2026-05-24
- 三方输入：`_claude-candidates.md` / `_codex55-raw.md` / `_agy-raw.md`

## 一、三方共识

- 一致否决「语义代码智能」这种"AI 行话"派 kicker
- 一致倾向「反问 / 痛点 / 直白价值」三大方向（不要"什么的语义层"定位派）
- 一致要求 desc 写具体场景（新人 / 资深 / 架构师），不堆名词

## 二、四方推荐

| 方 | 推荐 | 句风 |
|---|---|---|
| claude | 痛点共鸣派（"通灵"） | 情绪化 + 三角色 |
| codex 5.5 | 直白收益派（"先看影响"） | 直白 + 价值确定 |
| agy | 反问派（"改这行会影响哪里"） | 反问 + 高同理心 |

claude / codex / agy 三家虽推荐不同方案，但都圈在「反问 + 痛点 + 直白」三派中。我合并去重后挑出 4 个最强候选，呈给用户决断。

## 三、四个最终候选（待用户挑选）

### 候选 A — 反问钩子派

```
kicker zh: 改前一问
kicker en: Ask before you change
title zh:  这次改动，会牵动多少代码？
title en:  How far does your next change reach?
desc zh:   Code Scalpel 把仓库变成一张可问的地图。改前看清影响，读代码不再靠 grep 加猜。
desc en:   Code Scalpel turns your repository into a queryable map. See impact before you change. Read code without grep-and-guess.
```

合并自 claude-1 / codex-2 / agy-2，三家都认为「反问」是 Code Scalpel 最直观的入口。

### 候选 B — 极简动作派（Vercel 风）

```
kicker zh: 代码语义工作台
kicker en: A semantic workbench for code
title zh:  上传 · 解读 · 演进。
title en:  Upload. Understand. Evolve.
desc zh:   一次上传，自动展开成调用图、影响地图与架构文档。读、改、写代码都从同一份地图出发。
desc en:   Upload once. Get a call graph, an impact map, and architecture docs you can query. Read, change, and ship from one shared map.
```

三动词节奏感最强，最有「品牌印记」。

### 候选 C — 痛点共鸣派

```
kicker zh: 给读代码的工程师而生
kicker en: Made for engineers who read code
title zh:  读懂陌生代码，不该靠通灵。
title en:  Reading unfamiliar code shouldn't be guesswork.
desc zh:   让任意仓库可问可查。新人当周上手，老兵改前看清影响，架构师拿到能审的图。
desc en:   Make any codebase queryable. Onboard newcomers in days, validate changes before commit, and ground architecture decisions in evidence.
```

claude 自荐方向。中文「通灵」词更鲜活；desc 一句话覆盖三角色。

### 候选 D — 直白价值派

```
kicker zh: 改动影响分析
kicker en: Change impact analysis
title zh:  改代码前，先看影响。
title en:  Know impact before you change code.
desc zh:   先知道谁会被影响，让上手、评审和架构判断都有依据。
desc en:   See who a change affects, so onboarding, reviews, and architecture decisions have evidence.
```

codex 5.5 自荐方向。最短最直白，但少了情绪钩子。

## 四、伴随调整

不论用户选哪个，以下文案一并调整（也属"蠢"嫌疑）：

| key | 现状 zh | 建议 zh | 现状 en | 建议 en |
|---|---|---|---|---|
| `home.modulesTitle` | 从合适的工作台开始 | 选一个入口开始 | Start from the right surface | Pick where you start |
| `home.modulesDesc` | 每个模块都是同一语义平台上的聚焦入口。 | 四个入口，背后是同一份代码地图。 | Each module is a focused entry into the same semantic platform. | Four entries, one shared code map. |

## 五、变更点清单

- `web/app/src/lib/i18n.tsx` 改 9 个 key（中英各 4-5 个）
- 不动 page.tsx 排版骨架
- 不动配色
- 不动后端 / API / schema

## 六、验证方案

1. `cd web/app && npx tsc --noEmit`
2. `cd deployments && docker compose up -d --build frontend`
3. `curl /` 200
4. 用户浏览器实测：hero 文案、模块区文案
