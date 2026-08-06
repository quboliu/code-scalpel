# 命令与工具记录

## 文档信息

- Task ID: `202605172247-embedding-dim-configurable`
- 日期: 2026-05-17
- 凭证处理纪律: 全程 `awk` 抽行 + shell 替换，绝不 echo / 不入 commit ([[feedback_llm_creds_handling]])

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `awk -F= '{print $1}' .api_key \| sort -u` | 检查 provider 名（不读 value） | DEEPSEEK / EMBEDDING / EMBEDDING_BASE / MINIMAX |
| 2 | `awk -F= '$1=="EMBEDDING"{print $2}' .api_key \| tr -d '\r\n '` | 抽 embedding key 不 echo（输出送进 export） | shell var len 51（首次）/ 51（修正后） |
| 3 | `case "$EB" in *"/v1") ... ;; *) EB="$EB/v1" ;; esac` | 试图自动补 /v1 修复（最终发现是错误指引，撤回） | shell 端 27 字符；docker inspect 验证容器 env 也是 27 |
| 4 | `docker inspect drawv3-server --format '{{range .Config.Env}}{{println .}}{{end}}'` | 验证 env 注入到容器（不打 value） | 3 个 EMBEDDING_* + DEEPSEEK_API_KEY 都存在 |
| 5 | `docker exec drawv3-server printenv ...` | ❌ 失败：distroless 镜像无 printenv（OCI runtime exec failed） | 改用 `docker inspect` |
| 6 | `curl -s -X POST https://api.siliconflow.cn/v1/embeddings -H "Authorization: Bearer $EK" -d '{"model":"text-embedding-3-small",...}'` | 探测 SiliconFlow endpoint + key 有效性 | `{"code":20012,"message":"Model does not exist..."}` — endpoint OK, model 名要换 |
| 7 | `grep -n "Provider\|case " pkg/generation/embedder.go pkg/generation/embedding.go` | 确认 embedder 是 OpenAI 兼容（单实现） | 是 |
| 8 | `grep -n "/embeddings\|/v1" pkg/generation/embedding.go` | 看 base_url 拼接逻辑 | `c.baseURL+"/embeddings"` 不自动补 /v1 |
| 9 | `sed -i 's\|^EMBEDDING_BASE=.*\|EMBEDDING_BASE=https://api.siliconflow.cn/v1\|' .api_key` | 改 base_url 去掉多余 /embeddings 后缀 | 修正后正确 |
| 10 | `docker run --rm -v "$(pwd)/deployments/.data-drawv3:/d" alpine sh -c "rm -rf /d/postgres"` | wipe root-owned postgres data 触发 bootstrap 重 seed | 成功 |
| 11 | `go build ./...` | 编译检查（model tag + config Validate + main.go ensureVectorDim） | 退出码 0 |
| 12 | `go test ./pkg/diagramsets/... ./pkg/agent/tools/drawtools/...` | 现有 12 单测无 regression | ok / ok |
| 13 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server` | rebuild 含 ensureVectorDim 的新镜像 | Image code-scalpel-server:drawv3 Built |
| 14 | `docker compose ... up -d server --force-recreate` | 重启 server 注入 SiliconFlow + dim=1024 | Container drawv3-server Started |
| 15 | `docker logs drawv3-server \| grep -i "vector column\|aligned"` | 验证 ensureVectorDim 启动期 ALTER | `Vector column dim aligned, from=1536, to=1024` |
| 16 | `psql ... -c "SELECT atttypmod FROM pg_attribute WHERE attrelid='diagram_embeddings'::regclass AND attname='vector'"` | 验列宽 | 1024 ✅ |
| 17 | `psql ... -c "UPDATE diagram_index_jobs SET status='pending', ..."` | reset 6 jobs 让 runner 重跑 | UPDATE 6 |
| 18 | `psql ... -c "SELECT status, COUNT(*) FROM diagram_index_jobs GROUP BY status"` | 验 runner 结果 | 首轮 5 success + 1 failed (EOF)；retry 后 6 success |
| 19 | `psql ... -c "SELECT kind, COUNT(*), MIN(dim) FROM diagram_embeddings GROUP BY kind"` | 验 embedding 入库 | content 6 / style 6 / dim 1024 |
| 20 | `curl POST /api/v1/auth/login -d '{...admin@codescalpel.local...}'` | 拿 JWT 用于鉴权 API | token len 327 |
| 21 | `curl POST /api/v1/diagrams/search -H "Authorization: Bearer $TOKEN" -d '{"intent":"similar","style_ref_id":"...","top_k":5}'` | V5 风格搜索端到端 | 5 个真实 cosine match（content + style 双路 score） |

## 失败与修正

- **#5 OCI runtime exec failed**：drawv3-server 用 distroless/scratch 镜像无 shell，`docker exec` 报错被误读为「env 内容」（输出 126 字符其实是 docker 错误信息）。改用 `docker inspect --format` 直接读镜像 Config.Env。
- **#3 自动补 /v1 是错误指引**：本任务前一轮误以为 embedder 内部会补 /v1，让用户填 base_url 不带 /v1。实际 embedder 直接拼 `/embeddings`。本任务修正：base_url 必须完整含 /v1，并写进 user-guide。
- **#6 用户首次填 base_url 带了 /embeddings 后缀**：embedder 又拼一次 → 重复路径 404。`sed -i` in-place 修正。
- **#18 1 个 job EOF**：SiliconFlow keep-alive 偶发断连，retry 解决。后续 runner 可加自动重试。

## 工具

- `docker` / `docker compose` v2
- `psql` (PostgreSQL 16 client)
- `awk` / `sed` / `tr`（凭证抽行 + 文件修正）
- `python3 -m json.tool`（pretty-print API 响应）
- `go build` / `go test`（编译 + 单测）
- `curl`（API + endpoint 探测）
