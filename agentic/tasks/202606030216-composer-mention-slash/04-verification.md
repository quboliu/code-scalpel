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
