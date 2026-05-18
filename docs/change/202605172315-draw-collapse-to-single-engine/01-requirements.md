# 01 需求分析 — Draw 折叠为单引擎

## 文档信息

- Task ID: `202605172315-draw-collapse-to-single-engine`
- 任务分级: A 级（大规模 refactor，多文件改动，但不动 DB schema / 鉴权 / 公共 HTTP 协议）
- 上游 task: `202605172145-draw-v3-agent-redesign`（V3 实现并验完）+ `202605172247-embedding-dim-configurable`（dim 可配）
- 创建日期: 2026-05-17

## 需求背景

Draw 模块演进出 3 个并存的实现：

- `_legacy/` —— V1 老版（drawing-agent 风格的早期实现）
- `_v2/` —— V2 多引擎重构（mermaid/plantuml/graphviz/d2/excalidraw/drawio）
- `_v3/` —— V3 Agent 化 + 弹性 UI + Diagram Sets 向量化

V3 已带凭证 smoke 全集验过（A6 ✅），事实上能彻底取代 V2/V1 的所有用例。继续保留三套实现的代价：

- 心智负担：进 `/draw` 用户要选「engine」，开发者修 bug 要判断改哪套
- 命名污染：`DrawV3Page` / `_v3/` / `?engine=v3` / chat payload 里 `v: 3` —— 「v3」已经是当前唯一形态，命名暴露版本号失去意义
- 代码冗余：约 50 个 V2/Legacy 文件、3 个 Next.js API route（`/api/draw/{chat,mcp,render}`）几乎只服务 V2

用户要求：**干净地去掉 V2 + Legacy，让 V3 成为 Draw 唯一实现，并去掉 v3 命名痕迹。**

## 目标

把 Draw 模块从「三引擎可选 dispatcher」收敛为「单一 Draw」：

- G1: 删除 `_v2/`、`_legacy/`、`api/draw/{chat,mcp}/route.ts`（前端 + Next.js API 全清）
- G2: `_v3/` 内容上提到 `draw/` 根（保留功能子目录 `components/` `hooks/` `lib/`，去掉版本号目录这一层）
- G3: 所有标识符去 V3 后缀（`DrawV3Page` → 直接成为 `page.tsx`；`AIChatV3` → `AIChat`；`useDrawV3*` → `useDraw*` 等）
- G4: 后端 chat endpoint payload 去掉 `v: 3` 字段，前端 fetch body 跟着改
- G5: 旧 URL `/draw?engine=v2` / `?engine=v3` / `?engine=legacy` **硬 404**（不重定向、不软降级）
- G6: `docs/draw-user-guide.md` 大改为单引擎文档
- G7: drawv3-smoke stack 跑通新代码（rebuild frontend + server）+ 浏览器验

## 非目标

- 不动 V3 既有功能（页面布局、chat 协议、diagram sets API、indexer、embedder）
- 不重命名 docker compose project 名（`drawv3-smoke` 是部署 namespace，跟代码命名解耦；改名风险高收益低）
- 不重命名 task 历史目录 `docs/change/202605172145-draw-v3-agent-redesign/` 等（历史不动，CLAUDE.md 文档归档规则）
- 不动 backend `pkg/api/drawchat/` 模块名（`drawchat` 本身没带 V 字样，只去 payload 里的 `v` 字段）
- 不动 `deployments/docker-compose.drawv3-smoke.yml` 文件名 + container 命名（同上）

## 输入输出

### 输入

- 用户决策 4 项：
  1. 旧 URL 硬 404
  2. 取消 `_v3/` 子目录
  3. `_legacy/` 一起删
  4. 去掉 chat payload `v` 字段

### 输出

- 删除：≈ 50 个文件（_v2 29 + _legacy 9 + api/draw/{chat,mcp} 2 + 顶层 dispatcher 1 + V3 dispatcher 引用清理）
- 移动+改名：≈ 19 个 `_v3/` 文件提到 `draw/` 根 + 5 个 V2 复用文件提到 `draw/`
- 改：14 个 V3 内部 import 全部重写；后端 dto.go 删 V 字段；前端 useDrawAgentChat 删 v 字段；docs/draw-user-guide.md 重写
- 新增：无（不引入新模块）

## 影响范围

| 类别 | 涉及 |
|------|------|
| 前端 | `web/app/src/app/(dashboard)/draw/` 整个子树重组；`web/app/src/app/api/draw/` 删 chat/mcp，保留 render（如有独立用途） |
| 后端 | `pkg/api/drawchat/dto.go` 去 `V` 字段；`pkg/api/drawchat/handler.go` / `service.go` 不再读 V |
| 协议 | `POST /api/v1/draw-agent/chat` payload 删 `v: 3`；endpoint URL 保持不变（兼容性最小化） |
| 路由 | `/draw` 唯一入口；`?engine=...` 全部失效（硬 404，没设 redirect） |
| 文档 | `docs/draw-user-guide.md` 重写；历史 task docs 不动 |
| 数据 | 0（不动数据库 schema / 不删数据） |
| 镜像 | 需 rebuild frontend + server image |
| 部署 | smoke stack 重启即可，无凭证变化 |

## 约束条件

- C1: 必须保留 V3 已验完的全部功能（chat SSE 7 类事件、@ mention、diagram sets 双路检索、resizable 三栏、主题切换）
- C2: backend `pkg/api/drawchat/` 模块名不变（避免 router.go 大改 + smoke 脚本/curl 命令同步改）
- C3: `_v3/` 提升后保留 `components/hooks/lib` 三个功能子目录（30+ 文件平铺到 `draw/` 根会严重伤害可读性；Next.js 不会把无 page.tsx 的子目录当路由）
- C4: V2 中被 V3 复用的 5 个 components + 2 个 hooks + 5 个 lib 必须随 _v2 删除前先迁出到新位置（参见 02 §依赖图）
- C5: docker compose project 名、container 名、网络名、数据卷名都保留 `drawv3-*`（部署是 namespace 不是代码命名；改名风险大）

## 风险点

- R1: V3 reuse 了大量 V2 资源，必须先迁出再删，否则 build 红
- R2: 顶层 `page.tsx` 从 dispatcher 变成 Draw 主页，逻辑同步要小心（直接渲染原 DrawV3Page 内容）
- R3: Next.js `_v2/_legacy/` 的 `_` 前缀让 Next 把它们当 colocated（不参与路由），删除后无 URL 副作用，但要 grep 一遍 `Link` / `router.push` 找有没有硬编码 `/draw?engine=...`
- R4: smoke 脚本 `scripts/draw-v3-smoke.mjs` 引用 V1-V9 用例，重命名后部分用例（V7 回退 V2/Legacy）逻辑要改为「旧 URL 应 404」
- R5: `mcp-tools.ts` 等 V2 lib 可能有 1-2 个 V2 专用 utility 没人用了，可顺便清理；但要 grep 确认无外部引用
- R6: 镜像 rebuild 时 `NEXT_PUBLIC_API_URL` 必须 bake-in（前面发现过 build-time 变量问题）

## 验收标准

- A1: 前端 `web/app/src/app/(dashboard)/draw/` 下不再含 `_v2/` 和 `_legacy/` 两个目录
- A2: `_v3/` 子目录不再存在；`components/` `hooks/` `lib/` 直接作为 `draw/` 下子目录
- A3: 全代码（前端 + 后端）grep `DrawV3\|AIChatV3\|useDrawV3\|_v3\|engine=v3\|"v":\s*3` 返 0 命中
- A4: `/draw` 浏览器访问 200，UI 与之前 V3 完全一致
- A5: `/draw?engine=v2` / `?engine=v3` / `?engine=legacy` 浏览器访问返 404
- A6: V2/V3 chat SSE 端到端：浏览器 chat 输入「画一个登录流程」走 DEEPSEEK 真生成 mermaid（与 commit `af23557` 前同等）
- A7: `docs/draw-user-guide.md` 不再含 V2 / V3 / Legacy 三模块对照表述
- A8: `go build ./... && go test ./pkg/...` 全绿；`tsc --noEmit` 干净；12 单测继续 pass
- A9: rebuild 后的 stack `docker ps drawv3-{postgres,server,frontend}` 全 healthy
- A10: 完整 5 份交付文档 + commands.md，commit 拆分到 3-4 个语义独立的 commit（删 / refactor / 后端 / 文档），全部 push

## 相关链接

- 上游设计：`docs/change/202605172145-draw-v3-agent-redesign/03-design.md`
- 上游交付：`docs/change/202605172145-draw-v3-agent-redesign/05-delivery.md` §G3/G5
- dim 可配置：`docs/change/202605172247-embedding-dim-configurable/05-delivery.md`
- 关联记忆：[[project_draw_v2_status]]
