# 04 - 验证与部署

- Task ID：202605240833-home-hero-copy-redesign
- 日期：2026-05-24

## 改动文件

| 文件 | 改动 |
|---|---|
| `web/app/src/lib/i18n.tsx` | 改 5 个中英 key（home.kicker / heroTitle / description / modulesTitle / modulesDesc） |

不动：

- `web/app/src/app/page.tsx`（hero 排版骨架未变）
- 颜色 / 背景 / hero 右侧预览框 / 模块卡片 / Advisor widget
- 后端 / DB / API

## 改后文案对照

| key | 改前 zh | 改后 zh | 改前 en | 改后 en |
|---|---|---|---|---|
| home.kicker | 语义代码智能 | 代码语义工作台 | Semantic code intelligence | A semantic workbench for code |
| home.heroTitle | 看清一个代码库真正如何运转。 | 上传 · 解读 · 演进。 | See how a codebase really works. | Upload. Understand. Evolve. |
| home.description | 70 字长从句堆名词 | 一次上传，自动展开成调用图、影响地图与架构文档。读、改、写代码都从同一份地图出发。 | 同左 30+ 词 | Upload once. Get a call graph, an impact map, and architecture docs you can query. Read, change, and ship from one shared map. |
| home.modulesTitle | 从合适的工作台开始 | 选一个入口开始 | Start from the right surface | Pick where you start |
| home.modulesDesc | 每个模块都是同一语义平台上的聚焦入口。 | 四个入口，背后是同一份代码地图。 | Each module is a focused entry into the same semantic platform. | Four entries, one shared code map. |

## 自动验证

| 项 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `cd web/app && npx tsc --noEmit` | ✅ 零本任务错误（services-i18n.test 历史 type debt 与本任务无关） |
| 单测 | `npx vitest run` | ✅ 14 文件 / 100 case 全过 |
| 部署 | `docker compose up -d --build frontend` | ✅ Started |
| 路由 | `curl /` | ✅ 200 |
| 文案 SSR 生效 | `curl / \| grep '...'` | ✅ 抓到 `semantic workbench` + `Upload. Understand. Evolve` |

## 用户浏览器症状级验证清单

地址：`http://192.168.67.3:3000/`

| P0 | hero kicker 已从「语义代码智能」改为「代码语义工作台」 |
| P0 | h1 已从「看清一个代码库真正如何运转。」改为「上传 · 解读 · 演进。」 |
| P0 | description 已从 70 字长从句改为 ≤60 字两短句 |
| P0 | 模块区标题已从「从合适的工作台开始」改为「选一个入口开始」 |
| P0 | 模块区副标已从「每个模块都是同一语义平台上的聚焦入口」改为「四个入口，背后是同一份代码地图」 |
| P1 | 颜色 / 背景 / 排版骨架 / 右侧预览框 / 模块卡片 / 4 张卡片描述 / footer 全部未变 |
| P1 | 中文切换到英文（右上语言切换）后，对应的英文文案也已更新 |
| P1 | CTA「登录工作区」「浏览代码集」位置、颜色未变 |

## 回滚

`git revert <commit>` 即可。零数据风险。
