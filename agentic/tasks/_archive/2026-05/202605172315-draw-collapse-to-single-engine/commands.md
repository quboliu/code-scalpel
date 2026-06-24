# 命令与工具记录

## 文档信息

- Task ID: `202605172315-draw-collapse-to-single-engine`
- 日期: 2026-05-17

## 命令记录

| # | 命令 / 工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | `find draw -type f \| awk` 范围统计 | 评估 _v2 / _v3 / _legacy 文件数 | _v2 29 / _v3 19 / _legacy 9 |
| 2 | `grep -rln "from.*_v2\|from.*_legacy"` | 找外部对 V2/Legacy 的引用 | 仅 page.tsx + Next API + V3 引 |
| 3 | `grep -rn "from '" _v3 \| grep _v2` | V3 对 V2 的具体依赖矩阵 | 6 components + 2 hooks + engines/registry 与 types |
| 4 | `for f in {mcp-tools,...}; do grep ...` | 哪些 _v2/lib 真有外部引用 | mcp-tools 1 (Next API); 其他 0 |
| 5 | `mkdir _v3/_internal && git mv _v2/... _v3/_internal/...` × 19 | Commit 1 迁出 | OK |
| 6 | `git rm -rf _v2 _legacy api/draw/{chat,mcp}` | Commit 1 删 | OK |
| 7 | `sed -i 's\|@/...draw/_v2/\|@/...draw/_v3/_internal/\|g'` | 重写 V3 import | 7 文件 |
| 8 | `git show HEAD:...path > _v3/_internal/...` | 恢复漏迁的 4 个 lib + 2 个 canvas（templates/monaco-languages/persistence/export 等 V2 内部 used） | OK |
| 9 | `npx tsc --noEmit` × 多次 | 每次大改后类型校验 | baseline 11，post 5（净改善） |
| 10 | `git commit -m "refactor(draw): 迁出..."` | Commit 1 | `9c74a2e` |
| 11 | `git mv _v3/_internal/* draw/` | Commit 2 提升 _v3/_internal → draw/{components,hooks,lib} | OK |
| 12 | `git mv _v3/{components,hooks,lib}/* draw/...` | Commit 2 提升 _v3 内容 | OK |
| 13 | `git mv _v3/DrawV3Page.tsx draw-page.tsx → DrawShell.tsx` | Commit 2 重命名 | OK |
| 14 | `find _v3 -depth -type d -empty -delete` | 清空 _v3 残留空目录 | OK |
| 15 | `sed -i` 全树重写 `@/...draw/_v3/...` → `@/...draw/...` + `AIChatV3` → `AIChat` | Commit 2 import + 标识符改名 | OK |
| 16 | `git commit -m "refactor(draw): _v3 内容提升..."` | Commit 2 | `62c5f02` |
| 17 | `grep -n "V int\|json:\"v"` pkg/api/drawchat | 找后端 V 字段 | dto.go:19 handler.go:48 |
| 18 | Edit dto.go: 删 `V int`; handler.go: 删 `if req.V != 3` | Commit 3 | OK |
| 19 | `sed -i '/^[[:space:]]*v: 3,$/d'` 前端 useDrawAgentChat + smoke 脚本 | 同 Commit 3 | OK |
| 20 | `go build ./... && go test ./pkg/...` | 后端 build + 12 单测 | 全绿 |
| 21 | `git commit -m "refactor(api): drawchat 去 v 字段"` | Commit 3 | `f240668` |
| 22 | `wc -l docs/draw-user-guide.md && grep ^## 全章节` | 评估文档重写范围 | 285 行 13 章节 |
| 23 | `Write docs/draw-user-guide.md` 重写为单引擎 | Commit 4 | 285 → 180 行 |
| 24 | `git commit -m "docs(draw): user-guide 改写..."` | Commit 4 | `79980eb` |
| 25 | `docker compose -p drawv3-smoke ... build server frontend` | rebuild 镜像 | 两个镜像 Built |
| 26 | `set -a; ... awk 抽凭证 ...; up -d server frontend --force-recreate` | 重启 stack with creds + dim=1024 | 全 healthy |
| 27 | `curl -s -o /dev/null -w "HTTP %{http_code}\n" /draw?engine=v2` | 验 404 | ❌ 第一次返 200（page-level notFound 行为问题） |
| 28 | Edit page.tsx 加 `dynamic = 'force-dynamic'` | 试图修 status | 仍 200 |
| 29 | Write `draw/not-found.tsx` | 试图加 not-found boundary | 没被 Next 编译到 server 端，仍 200 |
| 30 | Write `web/app/src/middleware.ts` 拦 `/draw?engine=*` 直接 NextResponse 404 | 改 middleware 路径 | ✅ 全 404 |
| 31 | rm `not-found.tsx`（中间方案产物） | 清理 | OK |
| 32 | `curl POST /api/v1/auth/login → token; POST /draw-agent/chat with new payload (no v)` | chat SSE 端到端 | ✅ DEEPSEEK 真生成 6 节点 mermaid |
| 33 | `curl /api/v1/diagrams?q=流程` + `/api/v1/diagrams/search { style_ref_id }` | V4 + V5 验证 | items=2 / matches=3 (final 0.78-0.80) |
| 34 | `psql -c "SELECT atttypmod, COUNT(*) FROM diagram_embeddings ..."` | 数据完整性 | 1024 / 12（无损） |
| 35 | `git commit -m "fix(draw): 旧 URL middleware 404 + force-dynamic"` | Commit 5 | `2c5f5f7` |
| 36 | `git push origin feat/draw-v3-agent-redesign` | 全部推送 | 5 commits pushed |

## 工具

- `git`（mv / rm / commit / push / show / diff）
- `sed` / `awk`（批量重写 import path + 凭证抽行）
- `find` / `grep`（依赖矩阵 + 残留扫）
- `npx tsc --noEmit`（类型校验）
- `go build` / `go test`（后端构建 + 单测）
- `docker compose` / `docker run`（rebuild + 重启 + 数据卷清理）
- `psql`（DB 验证）
- `curl`（HTTP / SSE 测）
- `python3 -m json.tool`（响应 pretty）

## 关键失败模式

1. **commit 1 漏迁 V2 lib 内部依赖**：grep 显示 `templates / monaco-languages / persistence / export` 外部引用 0 → 我以为可直接删；但 V2 内部 `DiagramLibrary / CodeEditorPanel / useDrawProject` 引用了它们。tsc 报错后用 `git show HEAD:...` 从被删 commit 恢复到 `_v3/_internal/lib/`
2. **Next 14 `notFound()` 不返 404 status**：force-dynamic + 本地 not-found.tsx 都没修好；最终改 middleware 拦截
3. **`docker exec drawv3-server` OCI runtime exec failed**：distroless 镜像无 shell；改用 `docker inspect --format` 直接读 env
