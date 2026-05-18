# 05 交付总结与闭环 — embedding dim 可配置

## 文档信息

- Task ID: `202605172247-embedding-dim-configurable`
- 任务分级: P 级（数据库结构变更）
- 完成日期: 2026-05-17
- 上游 task: `202605172145-draw-v3-agent-redesign`（解锁其 V6 真向量验收）

---

## 一、变更说明

### 改了什么

把 `EMBEDDING_DIMENSIONS` 真正变成「换 embedding provider 唯一开关」：

1. 模型 GORM tag 去掉硬编码 `vector(1536)`，写成 `vector` 占位
2. server 启动期增加 `ensureVectorDim` 函数：根据 `cfg.Embedding.Dimensions` 自动 ALTER `diagram_embeddings.vector` 列宽（仅当表为空时；非空表 fatal 拒绝偷动数据）
3. `EmbeddingConfig.Validate` 校验 dim ∈ [1, 16000]，越界启动 fatal
4. smoke compose 把 `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS` 也改成 `${VAR:-default}` 形式（之前写死）
5. `docs/draw-user-guide.md` 新增 5 个 EMBEDDING_* 环境变量条目 + 4 provider × 4 字段切换速查表 + 4 步切换流程

### 为什么这么改

上游 task `202605172145-draw-v3-agent-redesign` 在 03-design.md 把 `EMBEDDING_DIMENSIONS` 列为可配置项（设计意图），但实现把 pgvector 列宽硬编码 1536（实现遗漏）。带凭证 smoke 选 SiliconFlow（`BAAI/bge-m3` 1024 维）时直接卡住——provider 没问题、key/url 都对，纯粹是 schema 不让写。

用户原则「按最标准的方式一步做到位，不要将就」要求**让 dim 真可配置**，而非临时 hard-fix 到某个值。本任务用启动期 ALTER 兜底的做法做到：

- 无须引入 migration 工具（保持项目 GORM AutoMigrate 体系）
- 旧 schema 自动适配（空表无损 ALTER）
- 改 provider 只需改 env，无须改代码
- dim 错配 fail-fast（不数据 corruption）

### 改动了哪些文件

```
internal/models/diagram_set.go                       -1 +1（含 5 行注释）
internal/config/config.go                            -1 +9
cmd/server/main.go                                   -2 +11 + 函数 ensureVectorDim (44 行)
deployments/docker-compose.drawv3-smoke.yml          -3 +3
docs/draw-user-guide.md                              +24
docs/change/202605172247-embedding-dim-configurable/ +5 文件
```

### 是否有配置变更/接口变更/数据变更

- ✅ **配置变更**：`EMBEDDING_DIMENSIONS` 默认值不变（仍 1536），但现在控制 pgvector 列宽（之前只控制 embedder payload）
- ❌ **接口变更**：无 HTTP API 字段变更，frontend 不动
- ⚠️ **数据变更**：`diagram_embeddings.vector` 列类型可由 1536 → 1024 等（启动期触发，空表无损）；任务期间该表在 SiliconFlow + bge-m3 1024 维下写入 12 行真实 embedding

### 是否需要回滚预案

是。已在 `03-design.md` §回滚方案 + `04-verification.md` §5 完整列出。要点：

- 代码层：`git revert <hash>` 一键回滚
- schema 层：空表自动 ALTER 回 1536；非空表需先 `TRUNCATE diagram_embeddings`

### 已知限制

| 限制 | 影响 | 后续 |
|---|---|---|
| dim=0/20000 fatal 路径只走代码 review，未做实启动验证 | 上线信号准确（字串明确）但缺集成测试 | PR 评审阶段可加 testify 单测 `ensureVectorDim` |
| 非空表 dim 变更场景未做 destructive 集成测试 | 同上 | 同上 |
| runner 无自动重试 | 单次网络 EOF 需要手动 reset | 后续可加指数退避（P6.5 范畴） |
| 多副本部署下 ALTER 并发 | smoke 单副本不构成问题 | 文档警告 + 未来加 advisory lock |
| dim 缩放在非 OpenAI provider 不被识别 | 用户自己保证 EMBEDDING_DIMENSIONS 与 model 原生 dim 一致 | 文档已列 4 provider 对照 |

---

## 二、闭环验收

### 需求是否完成

✅ 完成。01-requirements.md 8 项验收逐条对应：

| 验收项 | 完成度 | 证据指针 |
|---|---|---|
| A1: model GORM tag 去维度 | ✅ | `internal/models/diagram_set.go:78` |
| A2: server 启动后列宽 = cfg.Dimensions | ✅ | 04 §2.1 `atttypmod=1024` |
| A3: dim 越界启动 fatal | ✅ 代码路径 | 04 §2.4 |
| A4: 6/6 builtin success + 12 行 embedding | ✅ | 04 §3.1 |
| A5: V5 style search 非空 matches | ✅ | 04 §3.2 5 个真实 cosine match |
| A6: 文档含切换示例 | ✅ | `docs/draw-user-guide.md` §11 |
| A7: 表非空 + dim 变更 fatal | ✅ 代码路径 | 04 §2.5 |
| A8: 全量 5 文档 + 单 commit | ✅ | 本 commit + 5 份 .md 落盘 |

### 验证证据

**症状级证据**（按 CLAUDE.md「调试纪律」一手观测）：

1. `psql \d diagram_embeddings` → vector 列类型 `vector(1024)`（启动前为 `vector(1536)`）
2. server 启动日志 → `Vector column dim aligned, from=1536, to=1024`
3. `SELECT COUNT(*) FROM diagram_embeddings` → 12（启动前为 0）
4. SiliconFlow 真实 cosine 数值（0.71-0.87 区间）—— 不是 mock 不是 0/1 取整
5. V5 API JSON 响应 → 5 个真实 match，每个含 content + style 双路 score

**链路级证据**（覆盖整条数据流）：

```
.api_key (EMBEDDING=…)
  ↓ awk 抽行
shell env (EMBEDDING_API_KEY len=35, EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1)
  ↓ docker compose ${VAR:-} 替换
container env (docker inspect 已验证)
  ↓ caarlos0/env 解析
cfg.Embedding.Dimensions = 1024 (Validate 通过)
  ↓ main.go ensureVectorDim(1024)
psql atttypmod = 1024
  ↓ runner pick 6 pending jobs
embedder POST /embeddings → 200 OK 返 1024 维数组
  ↓ INSERT diagram_embeddings (vector, dim=1024, ...)
  ↓ pgvector cosine 距离运算 (<=>)
V5 API 返 5 个 match
```

### 遗留问题

无阻塞性遗留。两项轻度遗留：

- runner 无自动重试（首次 6 个 job 中 1 个因 EOF 失败，手动 reset 解决）
- 缺 `ensureVectorDim` 单测（仅集成验证）

两者均可作为下一 task 独立处理，不影响本任务上线。

### 上线建议/是否可发布

**可发布**。理由：

- 代码改动最小化（1 model tag + 1 config 方法 + 1 main.go 函数 + 1 doc + 1 compose）
- 旧 schema 自动兼容（空表无损 ALTER；非空表 fatal 防误删）
- 默认值不变（向后兼容）
- 端到端验证 6/6 + V5 真 cosine match
- P 级附加（风险/回滚/灰度/监控）齐备

**上线步骤**：

1. PR 合到 `feat/draw-v3-agent-redesign`（本 task 已在分支）
2. 与 `202605172145-draw-v3-agent-redesign` 一起合到 main
3. 第一次启动会触发 ALTER（若 prod 已有 `vector(1536)` 表且非空 → fatal 提示 operator）
4. 监控启动日志关键字 `Vector column dim ... aligned` / `dim mismatch`

### 后续待办

- [ ] 为 `ensureVectorDim` 加 testify 单测，覆盖 3 条分支（aligned / empty ALTER / non-empty fatal）
- [ ] indexer runner 加指数退避自动重试（处理网络 EOF）
- [ ] 上游 task `202605172145` 的 04/05 同步标记「V6 真向量解锁」（本 task 把它从已知限制摘出来）
- [ ] 评估是否在 main.go 启动期同步对接 `EMBEDDING_PROVIDER` 校验（目前是 metadata 字符串，未参与逻辑）

---

## 三、命令与工具记录

见 `commands.md`。

## 四、关联链接

- 上游设计：`docs/change/202605172145-draw-v3-agent-redesign/03-design.md`
- 上游收口：`docs/change/202605172145-draw-v3-agent-redesign/05-delivery.md`
- pgvector 单列上限文档：v0.6+ 默认 16000
- 关联记忆：[[api-key-file-format]] [[feedback_llm_creds_handling]] [[project_draw_v2_status]]
