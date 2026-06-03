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

## 结论
切片 1（draw）整条纵切（前端 chip → 结构化负载 → 后端 owner-scoped 取候选 / per-kind resolver / skill 过滤）在 live 上跑通，console 门禁 0，无回归。共享 Composer + 冻结契约可供切片 2-4 复用。
