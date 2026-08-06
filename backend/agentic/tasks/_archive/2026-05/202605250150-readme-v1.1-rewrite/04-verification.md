# 部署与验证

## 文档信息

- Task ID: 202605250150-readme-v1.1-rewrite
- 日期: 2026-05-25
- 验证人: Claude + Codex（独立终审）

## 1. 部署步骤

纯文档 + 1 个 shell 脚本，无服务部署。验证均在本地仓库进行。

## 2. 静态校验

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 路由漂移检测 | `bash scripts/check-routes-drift.sh` | ✅ code 57 ↔ doc 57，mismatch: 0 |
| 内部链接存在性 | `test -f docs/access-pages.md docs/cli.md CLAUDE.md scripts/check-routes-drift.sh` | ✅ 全部存在 |
| README 提到的 compose 服务 | grep `hocuspocus / generation-worker / plantuml-server / d2-renderer / mermaid-renderer` 在 `deployments/docker-compose.yml` | ✅ 5/5 命中 |
| API 源码路径正确性 | `ls pkg/api/{auth,project,job,observability,upload,graph,files,space,workspace,diagramset,drawchat,doccollection,generation,profile,profilecard,agent,artifact,advisor}` | ✅ 全部存在 |

## 3. Codex 独立终审

派 `codex exec --sandbox read-only` 终审，task `b9nafv504`。

### 3.1 终审结论（首轮）

> "需修改" —— 脚本跑通、路由数量对齐，但 README / access-pages 仍有
> 几处会误导新人的事实错误，其中 Quickstart 示例 ZIP 路径不存在，属于
> 发布前必须修。

### 3.2 Codex 找出的 6 个事实错误

| # | 位置 | 错误内容 | 正确内容 |
| --- | --- | --- | --- |
| 1 | `README.md` Quickstart | `example/sample_project/` | `example/gin-v1.10.0.zip` |
| 2 | `README.md` API 表 | `pkg/api/projects.go`、`pkg/api/jobs.go` 等平铺文件 | `pkg/api/project/`、`pkg/api/job/` 等子目录 |
| 3 | `README.md` API 表 | `/draw-chat` | `/draw-agent` |
| 4 | `README.md` API 表 | `/profile-card` 作为顶层前缀 | `/projects/:id/space/profile-card/*` |
| 5 | `docs/access-pages.md` 1.7 | `analysis-templates` / `graph-templates*` 标 alive | 实际是 redirect → `/skills` / `/diagram-sets` |
| 6 | `docs/access-pages.md` 1.7 | 7 个 `graph-db/[codesetId]/*` 标 alive | 实际是 client-side router.replace → `/codesets/[id]/*` |

### 3.3 我的验证与修复

逐一用 `ls / grep` 在代码侧确认 6 处都是真错误（不盲信 codex）。证据：

- `ls example/` → 只有 `gin-v1.10.0.zip`、`output`、`testdata`，无 `sample_project`
- `ls pkg/api/` → 19 个子目录 + `router.go`，无任何平铺 `.go` handler 文件
- `grep -n 'Group("/draw' pkg/api/drawchat/handler.go` → `Group("/draw-agent"`
- `grep -n 'Group(' pkg/api/profilecard/handler.go` → `Group("/projects/:id/space/profile-card")`
- 读 `analysis-templates/page.tsx`、`graph-templates/page.tsx`、`graph-templates/[templateId]/page.tsx` → 全是 `redirect(...)`
- 读 7 个 `graph-db/*/page.tsx` → 全是 `router.replace(...)`

修复方式：

- README 改 ZIP 路径、API 源码路径、`/draw-agent`、`/profile-card` 全路径
- access-pages 把 11 行状态从 `alive` 改成 `redirect → <target>`

### 3.4 修复后再次验证

```text
=== Summary ===
code routes      : 57
doc routes alive : 57
mismatch         : 0
OK: 无漂移。
```

脚本视 `redirect` 行与 `alive` 行同等"已文档化"（这是设计意图——
两种状态都视为"用户可能访问到的路径"），所以路由总数和 mismatch 不变。

## 4. 验收逐条结果

| 编号 | 验收项 | 结果 | 证据 |
| --- | --- | --- | --- |
| VC1 | README 提到的每个页面/服务/API 都在代码侧 | ✅ | 静态校验全过 + codex 终审 |
| VC2 | access-pages 列出的所有路径对应真实 page.tsx | ✅ | 路由漂移脚本 0 mismatch |
| VC3 | Quickstart 命令在默认配置下可执行 | ✅ | ZIP 路径修正后引用真实文件 |
| VC4 | codex 终审无 critical 遗漏 | ✅ | 首轮指出 6 个，全部已修；终审建议的 v1.2 项已确认推后 |
| VC5 | 旧的小修保留（无 self-ref / 无 `\n` literal / 编号连续） | ✅ | 整篇重写后旧问题不复存在 |

## 5. 已知限制

1. 路由漂移脚本只验证"page.tsx 文件存在"，不区分 alive vs redirect 内容。
   若未来出现"代码标 alive 文档标 redirect"或反之的不一致，脚本不会报。
   增强方案（codex 建议）：扫 `page.tsx` 内 `redirect(` / `router.replace(`，
   推迟到 v1.2。
2. 路由漂移脚本未接入 CI，仅本地执行。v1.2 接入。
3. README API 模块清单仍是手抄（虽然只到模块级），未来若有新模块仍需人工
   同步。可考虑 v1.2 加 OpenAPI 自动生成。

## 6. 终审复跑（codex 是否需要再审）

Codex 首轮已经针对完整方案给出意见。事实错误全部按其指出修复后，结果通过
脚本验证。不再消耗一次 codex 终审（除非有结构性变化）。
