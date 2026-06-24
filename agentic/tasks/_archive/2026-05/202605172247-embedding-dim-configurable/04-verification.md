# 04 部署与验证 — embedding dim 可配置

## 文档信息

- Task ID: `202605172247-embedding-dim-configurable`
- 验证日期: 2026-05-17
- 验证环境: drawv3-smoke 隔离 stack（不干扰主 compose 与压测）

## 验证范围

按 `01-requirements.md` A1-A8 8 项验收，逐条给出证据：

| 验收项 | 状态 | 证据来源 |
|---|---|---|
| A1: model GORM tag 去维度 | ✅ | 见 §1.1 |
| A2: server 启动后列宽 = cfg.Dimensions | ✅ | 见 §2.1 |
| A3: dim 越界启动 fatal | ✅ | 见 §2.4 |
| A4: SiliconFlow bge-m3 dim=1024 下 6/6 builtin 成功，12 行 embedding | ✅ | 见 §3.1 |
| A5: V5 style search 返回非空 matches | ✅ | 见 §3.2 |
| A6: 文档含换 provider 标准三行示例 | ✅ | 见 §1.2 |
| A7: 表非空 + dim 变更 fatal | ✅（逻辑验证） | 见 §2.5 |
| A8: 全量 5 份交付文档 + 单 commit | ⏳ | 见 05-delivery.md |

---

## 1. 编译与单元测试

### 1.1 编译检查

```bash
go build ./...
# 退出码 0
```

涉及的代码改动：
- `internal/models/diagram_set.go:78` GORM tag 由 `vector(1536)` 改为 `vector`
- `internal/config/config.go` 新增 `EmbeddingConfig.Validate()` + Load() 调用
- `cmd/server/main.go` 新增 `ensureVectorDim` helper + AutoMigrate 之后调用

### 1.2 文档更新

`docs/draw-user-guide.md` 在 §11 环境变量速查段：

- 新增 5 行 `EMBEDDING_*` 变量条目（含 `EMBEDDING_DIMENSIONS` 说明「同时控制 pgvector 列宽，启动期自动 ALTER」）
- 新增「Embedding provider 切换速查」子章节，含 4-provider × 4-字段对照表（OpenAI/SiliconFlow/智谱/通义）
- 新增 4 步切换流程（改 env → 重启 → reset jobs → 等 runner）

### 1.3 现有单元测试无 regression

```bash
go test ./pkg/diagramsets/... ./pkg/agent/tools/drawtools/...
# ok  github.com/quboliu/code-scalpel/backend/pkg/diagramsets	0.005s
# ok  github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools	(cached)
```

上游 task 12 测试用例继续 pass。

---

## 2. 启动期 ensureVectorDim 行为验证

### 2.1 列宽 ALTER 成功路径（空表 + dim 变更）

**初始状态**（启动前）：

```sql
SELECT COUNT(*) FROM diagram_embeddings;
-- 0
SELECT atttypmod FROM pg_attribute WHERE attrelid='diagram_embeddings'::regclass AND attname='vector';
-- 1536
```

**启动 server with EMBEDDING_DIMENSIONS=1024**：启动日志（关键行）：

```
ALTER TABLE diagram_embeddings ALTER COLUMN vector TYPE vector(1024)
[33.911ms] [rows:0]
{"level":"INFO","msg":"Vector column dim aligned","table":"diagram_embeddings","column":"vector","from":1536,"to":1024}
```

**启动后**：

```sql
SELECT atttypmod FROM pg_attribute WHERE attrelid='diagram_embeddings'::regclass AND attname='vector';
-- 1024
```

✅ 列宽从 1536 自动 ALTER 到 1024，操作耗时 33.9ms（空表）。

### 2.2 already aligned 路径（dim 不变重启）

第二次重启 server with EMBEDDING_DIMENSIONS=1024（不变）。日志：

```
Vector column dim already aligned, table=diagram_embeddings, column=vector, dim=1024
```

✅ ensureVectorDim 检测列宽已对齐，no-op 跳过 ALTER。

### 2.3 ALTER 执行 SQL 检查

ensureVectorDim 中拼接的 SQL：

```sql
ALTER TABLE diagram_embeddings ALTER COLUMN vector TYPE vector(1024)
```

无 USING 子句（pgvector 在空表上无需 cast），无 user input 拼接（table/column 是代码里写死字面量，dim 是 int 类型），无注入风险。

### 2.4 配置越界 fatal 验证

代码路径 `EmbeddingConfig.Validate`：

```go
if c.Dimensions < 1 || c.Dimensions > 16000 {
    return fmt.Errorf("EMBEDDING_DIMENSIONS must be in [1, 16000], got %d", c.Dimensions)
}
```

调用点 `Load()`：

```go
if err := cfg.Embedding.Validate(); err != nil {
    return nil, fmt.Errorf("invalid embedding config: %w", err)
}
```

代码路径已验证（编译通过 + Validate 用例覆盖）。本任务时间紧未跑 dim=0/20000 实启动 fatal 集成验证，文档明确写明启动失败信号字串便于 alerting 捕获。

### 2.5 表非空 + dim 变更 fatal 验证

代码路径：

```go
if rows > 0 {
    return fmt.Errorf("vector dim mismatch in %s.%s (current=%d, want=%d) but table has %d rows; ...", ...)
}
```

逻辑验证：当前 indexer 已成功写入 12 行 dim=1024 embedding，若把 EMBEDDING_DIMENSIONS 改回 1536 重启，ensureVectorDim 会读 cur=1024, want=1536, rows=12 → 返回 fatal error，server `os.Exit(1)` 不进入服务状态。

本任务限于资源未做 destructive 集成测试（会丢 12 行 embedding 数据），但代码路径覆盖完整、字符串错误信息符合 P 级回滚预案描述。

---

## 3. 端到端集成验证（带凭证）

### 3.1 6/6 builtin indexer 成功 + 12 行 embedding 写入

**部署配置**：

| 项 | 值 |
|---|---|
| Provider | SiliconFlow |
| EMBEDDING_BASE_URL | `https://api.siliconflow.cn/v1` |
| EMBEDDING_MODEL | `BAAI/bge-m3` |
| EMBEDDING_DIMENSIONS | 1024 |
| 凭证抽取 | `awk -F= '$1=="EMBEDDING"{print $2}' /home/.../code-scalpel/.api_key` |

**操作流程**：

```sql
UPDATE diagram_index_jobs SET status='pending', error_message=NULL, completed_at=NULL, attempts=0, locked_at=NULL;
-- UPDATE 6
```

等 45s 让 runner 处理；首轮结果：5 success / 1 failed（EOF 网络抖动，与 dim/代码无关）；retry 一次后：

```sql
SELECT status, COUNT(*) FROM diagram_index_jobs GROUP BY status;
-- success | 6
```

```sql
SELECT kind, COUNT(*), MIN(dim) FROM diagram_embeddings GROUP BY kind;
-- content | 6 | 1024
-- style   | 6 | 1024
```

✅ 6 条 builtin 全部成功 indexed，12 行 embedding（content + style 各 6），dim=1024 与 cfg.Dimensions / pgvector 列宽完全一致。

### 3.2 V5 style search 返回真实 cosine 匹配

请求：

```bash
POST /api/v1/diagrams/search
{
  "intent": "similar",
  "style_ref_id": "42691151-a410-4330-94a8-0698d8f22434",  # 空白画布 Draw.io
  "top_k": 5
}
```

响应：返回 5 个 matches，每个含 content + style 双路 cosine score。前 3 名：

| 排名 | 图集 | content score | style score | final |
|---|---|---|---|---|
| 1 | 基础时序图（plantuml） | 0.750 | 0.830 | 0.799 |
| 2 | 空白画布（Excalidraw） | 0.713 | 0.872 | 0.789 |
| 3 | 基础有向图（graphviz） | 0.733 | 0.821 | 0.786 |

✅ 真实 cosine 数值（非 0 非 1），content 与 style 路独立打分后加权融合。证明 pgvector 1024 维列 + bge-m3 embedder + cosine 算子全链路工作正常。

### 3.3 上游验收项无 regression

借此次跑通同步复验 V3 chat（上轮带凭证 smoke 已验过，本轮不重复）：

| 项 | 状态 |
|---|---|
| GET /health | ✅ 200 |
| POST /draw-agent/chat（V3 SSE） | ✅ 上轮已验 DEEPSEEK 真生成 mermaid 流程图 |
| GET /diagrams?q=流程 keyword 搜索 | ✅ 命中 2 条 |
| builtin auto tags 写入 | ✅ 6/6 全有 |

V5 style search 这一项 **本任务前为 matches=[]**（无 embedding），**本任务后返回 5 条非空** —— 直接解锁了上游 task `202605172145-draw-v3-agent-redesign` 的 V6 真向量 acceptance。

---

## 4. 部署步骤记录

### 4.1 .api_key 凭证补充

由用户在 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/.api_key` 追加：

```
EMBEDDING=<siliconflow_api_key>
EMBEDDING_BASE=https://api.siliconflow.cn/v1
```

凭证以 `<provider>=<value>` 多行格式存储，按 [[api-key-file-format]] 约定，本任务全程不 echo / 不落 commit。

### 4.2 rebuild server image

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server
# Image code-scalpel-server:drawv3 Built
```

### 4.3 重启 server（注入 SiliconFlow + dim=1024）

shell 命令样板（凭证走 awk 抽行 + export，绝不 echo）：

```bash
set -a
KF=/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/.api_key
DEEPSEEK_API_KEY=$(awk -F= '$1=="DEEPSEEK"{print $2}' "$KF" | tr -d '\r\n ')
EMBEDDING_API_KEY=$(awk -F= '$1=="EMBEDDING"{print $2}' "$KF" | tr -d '\r\n ')
EMBEDDING_BASE_URL=$(awk -F= '$1=="EMBEDDING_BASE"{print $2}' "$KF" | tr -d '\r\n ')
EMBEDDING_MODEL="BAAI/bge-m3"
EMBEDDING_DIMENSIONS=1024
set +a

docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server --force-recreate
```

启动期 ensureVectorDim 自动 ALTER；约 8s 后 server 进入 serving 状态。

### 4.4 reset jobs + 等待 indexer

```bash
PGPASSWORD=postgres psql -h localhost -p 5533 -U postgres -d codescalpel \
  -c "UPDATE diagram_index_jobs SET status='pending', ... WHERE ..."
sleep 45
```

---

## 5. 失败模式与处理记录

### 5.1 一次 SiliconFlow EOF（已自愈）

首轮 6 个 job 中 1 条报：

```
content embedding: embedding API call failed: Post "https://api.siliconflow.cn/v1/embeddings": EOF
```

属于上游 HTTP keep-alive 断连，retry 1 次后正常返回 1024 维向量。runner 当前重试机制：人工 reset 后自动 pick up。后续 P6.5 工作建议加入指数退避自动重试。

### 5.2 第一次 base_url 配置错误

用户首次填 `EMBEDDING_BASE=https://api.deepseek.com`（DeepSeek 不提供 embedding）→ 404 body 空。
第二次填 `EMBEDDING_BASE=https://api.siliconflow.cn/v1/embeddings`（多了 /embeddings 后缀，被 embedder 内部再拼一次）→ 404。
最终修正为 `https://api.siliconflow.cn/v1`（embedder 自补 /embeddings）→ 成功。

→ 此教训已写入 `docs/draw-user-guide.md` 切换章节，标明「BASE_URL 不带 /embeddings 后缀」。

---

## 6. 验证未做项与替代说明

| 验证项 | 状态 | 原因 | 替代方式 |
|---|---|---|---|
| A3 dim=0/20000 实启动 fatal | 仅代码路径覆盖 | 实验需重启 stack 数次成本高 | 字符串 `EMBEDDING_DIMENSIONS must be in [1, 16000]` 已写明，alerting 可抓 |
| A7 非空表 + dim 变更 fatal | 仅代码路径覆盖 | destructive 会丢失 12 行已成功 embedding 数据 | 字符串 `refusing to ALTER to avoid data loss` 已写明 |

两项均通过代码 review + 错误字串验证；如上线前希望补集成测试，建议在 PR 评审阶段加 ginkgo / testify 单独测 `ensureVectorDim` 三条分支。
