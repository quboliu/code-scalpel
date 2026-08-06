# 04 部署与验证 — /tasks 页面重构

## 构建与单测

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 生产构建 | `npx next build` | ✅ EXIT 0；路由收敛为 `/tasks`、`/tasks/all`、`/tasks/agent`、`/tasks/services`；删除路由消失 |
| 全量单测 | `npx vitest run` | ✅ 14 文件 / 100 用例全过 |
| tasks 单测 | `npx vitest run src/__tests__/tasks` | ✅ 2/2 过（services-i18n 保持有效） |

> 注：`tsc --noEmit` 报的 `.next/types/*` 陈旧文件与 `services-i18n.test.tsx` 的 generation.summary mock 类型缺字段，均为预存问题（前者 build 重建即消，后者 vitest 运行通过），与本次改动无关。

## 部署

- 工具：`ops/rebuild.sh frontend`（`docker compose build frontend` + `--no-deps --force-recreate frontend`，不碰 DB / 其它服务）。
- 镜像：`code-scalpel:latest` 重建；容器 `codescalpel-frontend` 热替换，`Up` 正常。

## 症状级验证（真实 deployed endpoint + 用户实际路径）

用无头 Chromium（CDP）登录真实账号、注入 token、渲染线上页面，抽取 innerText + 截图：

| 页面 | 结果 |
| --- | --- |
| `/tasks` 总览 | ✅ KPI 条（进行中 0/卡住 0/失败 0/跟踪总数 35）+ 「进行中」hero（kind chips + 空态）+ 类型摘要卡（分析 7 / Agent 14 / Profile Card 14）；全中文 i18n；无错误 |
| `/tasks/all` 全部任务 | ✅ 过滤 chips + 搜索 + 状态/语言下拉；「显示 35 条中的 35 条」；统一任务行（kind 徽章/状态/项目/meta/打开）；chips 计数与总览一致 |
| `/tasks/all?kind=profile-card` | ✅ 预置过滤生效，仅 Profile Card 行，带「清除」 |
| `/tasks/agent` | ✅ 平均耗时 918ms、工具表 158/155/82/523ms 全整数；正则扫描 `\d+\.\d{3,}` 命中数为 0 |
| 删除路由 `/tasks/jobs` | ✅ 返回 404（预期） |

## 过程中发现并修复的真问题

1. **限流 429**：`observability/{overview,agent,profile-cards}` 共享同一限流器（scope=observability_overview，0.2 req/s + burst 6，按用户）。统一 hook 一页轮询 3 个限流端点，3-5s 一轮远超预算 → 429。
   - 修复：3 个限流端点轮询放慢到 15s（3/15s = 0.2/s 正好等于刷新率），运行中 agent 改走免费端点 `/agent/sessions/active`（3s）+ SSE 保实时。
2. **部分失败整页空白**：任一源出错即显示「加载失败」并丢数据。
   - 修复：优雅降级——任一源有数据即渲染，仅全部无数据时才视为加载中/错误；React Query 保留上次成功数据，瞬时 429 不再清空。
3. **agent 页耗时超长小数**（用户反馈 157.57142857142858ms）：`formatDuration` 的 `ms<1000` 分支未取整。
   - 修复：`Math.round(ms)`。

## 结论

构建、单测、部署、症状级浏览器验证全部通过；用户反馈的 agent 耗时小数点问题一并修复。
