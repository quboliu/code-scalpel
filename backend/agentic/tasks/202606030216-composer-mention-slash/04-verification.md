# 04 部署与验证

task: 202606030216-composer-mention-slash

## 构建 / 单测（worktree 内，未碰 docker）
- Track A 前端：`npx tsc --noEmit` EXIT=0；`npm run build`（Next 生产 + ESLint）EXIT=0，含 `/workbench/draw` 全路由。
- Track B 后端：`go build ./...` pass；目标包 `go test` 全过；`doccreation` 26 FAIL 经 `git stash` 比对确认为既有 sqlite fixture 缺列，0 新增失败；`go vet`/`gofmt` 干净。
- 集成后主控复跑 `go build ./...`（合并后的 main）→ pass（前后端一起编译）。

## 部署（主控，主仓库目录）
- `docker compose build server frontend` → exit 0。
- `docker compose up -d --no-deps server frontend` → server + frontend Recreated/Started；postgres 等不动。
- server `Up (healthy)`，无 AutoMigrate lock 症状（日志仅见正常 job 队列 `FOR UPDATE SKIP LOCKED`）。B 改动均为加法查询参数 + 读现有表，AutoMigrate 无新列。

## live 症状级验证（frontend-verify skill + 真实 endpoint）

### 后端端点 smoke（带真实 token，curl）
| 端点 | HTTP | 返回 key |
| --- | --- | --- |
| `GET /documents?q=&page_size=3` | 200 | `documents,total` |
| `GET /projects?q=&page_size=3` | 200 | `projects,total,page,page_size` |
| `GET /doc-creation/templates?q=` | 200 | `templates,total` |
| `GET /diagram-paradigms?engine=mermaid&q=` | 200 | `paradigms,total` |
| `GET /agent/skills?target_type=draw&engine=mermaid&scope=available` | 200 | `skills` |

均 owner-scoped，JSON key 与前端 fetcher 预期逐字匹配。

### 前端交互（puppeteer，live `192.168.67.3:3000/workbench/draw`）
- Composer 接入：textarea 占位符 `Type your message... (@ 引资源 / 调命令)`。
- `/` 浮层：`/clear`、`/web`、`/fullscreen`(BUILTIN) + `/draw-engine-mermaid`(SKILL，来自后端 `/agent/skills` 过滤)。h=210。
- `@` 浮层（bare）：渲染 + 「Browse all…」逃生口；空 query 不取候选（type-to-search，`useCandidates` 显式空查询门禁，by design）。
- `@图`（CJK query via sendCharacter）：浮层出 `未命名图 mermaid · DIAGRAM SET`（按 kind 分组）+ Browse all，2 行。
- 选中候选（真实 mouse click 触发 `onMouseDown`）：textarea 清空 `@图`、浮层关闭、托盘出可删 chip `📊 未命名图 ✕`——**Q8 托盘模式成立**。
- **CONSOLE_ERRORS：0**（base/@/`/`/query/select 全程）。
- 既有 mermaid 流程图预览不退化。

## 结论（切片 1）
切片 1（draw）整条纵切（前端 chip → 结构化负载 → 后端 owner-scoped 取候选 / per-kind resolver / skill 过滤）在 live 上跑通，console 门禁 0，无回归。共享 Composer + 冻结契约可供切片 2-4 复用。

---

## 切片 2（doc）+ 切片 4（code-agent）live 验证（2026-06-03，merge 后统一部署）

部署：`docker compose build server frontend` exit 0（frontend next build = 集成 type-check 通过）→ `up -d --no-deps server frontend` → server Up(healthy)，无 AutoMigrate lock。集成 `go build ./...` 通过。

### 切片 2 — doc（`/workbench/doc`）
- Composer 接入：textarea 占位「Describe what you want to write or change…」。
- `/` 浮层(h=288)：`/clear`(BUILTIN) + **live 后端 doc skills**（target_type=document）`/auto_tag` `/format` `/reasoning` `/structure` `/doc_change_proposer`。
- `@图` 浮层(h=119)：diagram_set 候选「未命名图·DIAGRAM SET」「PostgreSQL执行select…架构图·DIAGRAM SET」+ Browse all。
- console error 0。DocContextValue↔references 边界映射，Plan 路径数据连续。

### 切片 4 — code-agent（`/codesets/:id/agent` Free Question）
- Composer 接入：textarea 占位「Ask anything about this codebase...」（位于「Free Question」段，页面底部）。
- **自动 `@codeset` 隐式 chip**：托盘出当前 codeset「zod (default sample)」（可删）。
- `/` 浮层(h=288)：`/clear`(BUILTIN) + **live 后端 code skills**（target_type=codeset）`/architecture_analyst` `/architecture_review` `/change_impact` `/impact_assessor`。
- `@图` 浮层(h=119)：diagram_set 候选 + Browse all。
- console error 0。

### 结论（切片 2/4）
两表面整条纵切在 live 跑通：`@`（owner-scoped 分组候选）+ `/`（内置 + 各表面 live skill：doc=document / code=codeset）+ console 门禁 0；doc Plan 路径与既有上下文连续；code-agent 当前 codeset 自动入引用。draw 切片无回归（drawchat 代码未被两切片触碰）。
> 验证注记：code-agent composer 在页面底部「Free Question」段，puppeteer 需先 `scrollIntoView` 再交互（首跑因 textarea 在 920 视口下方点空导致 `/` 未触发，scroll 后正常——测试方法问题，非缺陷）。

## 切片 5（共享 Composer 遗留增强，纯前端，2026-06-03）

约束遵守：只动 `web/`，未碰任何 Go 后端文件（`git status` 确认仅 `web/` + 03-design.md）；未改 Composer `@`/`/` 核心触发逻辑（`refreshTrigger` / IME composition guard / textarea 全部原样，Composer.tsx 仅新增 4 个 BrowseModal label prop）；保持 textarea + CJK IME 鲁棒。

### 构建 / type-check（worktree 内，未碰 docker / live）
- `npm ci`（未 symlink，worktree 独立装 345 包）→ 成功。
- `npx tsc --noEmit` → 首跑 2 处错（扩 ReferenceKind 引发：ReferenceTray 的 `Record<ReferenceKind>` 缺 symbol/file tone；doc-creation plan api 手写窄 union 不收 ComposerReference）；补 tone + 把窄 union 换成 canonical `ComposerReference[]` 后 → **EXIT 0**。
- `npm run build`（Next 生产 + ESLint）→ **EXIT 0**，全路由含 `/workbench/draw` `/workbench/doc` `/codesets/[id]/agent`；变更文件 0 warning/error。

### 三小项落地确认（代码级，live 验证留主控合并后统一跑）
1. **bare-`@` 最近/全部**：`useCandidates` 空 query 不再早返回空——trim 后空时 fan-out 各 kind fetcher 传 `q=''`（api 层 `if(params.q)` 跳过，等价 scope=mine 取前 N），debounce 0ms（无键入抖动）；非空照旧 200ms + query 过滤。后端零改动（`fetchReferenceLabel` 早已用空 q 调同端点，证端点支持）。
2. **BrowseModal 深预览**：壳 → 左列表 + 右预览。预览全部消费候选 fetcher 已内联进 `item.meta` 的字段（diagram_set→thumbnail/source/engine、document→markdown 摘要+word_count、writing_paradigm→body_markdown、diagram_paradigm/codeset→description），**零额外 detail API**。各 *Registry fetcher 同步补 meta 富字段。
3. **symbol/file kind**：调研结论 = **现成端点齐全，无需后端补端点**。symbol 复用 `graph/catalog?type=&search=`（`candidatesSymbol`，默认 type=Function），file 复用 `files/tree`（`candidatesFile`，前端拍平+子串过滤）。`ReferenceKind` 扩 `symbol|file`（加法）；仅在有 `projectId` 上下文的 code-agent 表面注册（draw/doc 无固定 project 不注册，与 §六 一致）。Cody 页面感知接入按同法复用，本轮不强塞。
