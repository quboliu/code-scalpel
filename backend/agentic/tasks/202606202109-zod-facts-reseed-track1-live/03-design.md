# 03 方案设计：用新 worker-ts 重生成 zod facts + 验证 Track 1 live

> 任务：202606202109-zod-facts-reseed-track1-live
> 关键安全约束：**本任务只产出 turnkey 工具与文档；live 执行由 HOST review 后亲自做。**
> 绝不 mutate 主 Neo4j、绝不 docker compose up/recreate、绝不 live 执行重生成。

## 一、为什么这样做

现状（见 02）：新 worker-ts 代码已在运行容器里，zod facts 仍是 2026-05-28 旧输出；差的
只是"再触发一次分析"。最小、最安全的触发 = **给 zod 插一个 pending typescript job + NOTIFY**，
让已在跑的 worker-ts 自动消费、用 Track 1 代码覆盖写 Neo4j。

不走 `POST /analyze` API：DTO `oneof=go java python c cpp rust` 把 typescript 挡死
（`pkg/api/job/dto.go:14`）。seed 本身就是 gorm 直插 job 行绕过该校验。

不重建镜像、不重启 server：dist 已含 Track 1，worker 在跑，PG 队列事件驱动。

## 二、候选方案对比

| 方案 | 做法 | 取舍 |
| --- | --- | --- |
| **A（选用）插 pending job** | 直插 1 行 `jobs`（pending/typescript/code_analysis）+ `pg_notify('job_ready_typescript')` | 只动 PG 1 行；不改代码、不重建镜像、不重启栈；worker 自动跑新代码覆盖写 Neo4j。最小面。 |
| B 改 DTO oneof + 走 API | 给 oneof 加 typescript，重建 server，`POST /analyze {force:true}` | 改公共接口 + 重建 server，面更大；且 zod 源未变需 `force`。超出本任务范围。 |
| C 删旧 job + 重启 server 让 seed 重建 | 删 zod 成功 job 行 → restart server → seed 建新 job | 要重启 server（栈动作）；比 A 重。 |

**选 A**：动作面最小、可逆性最好（最坏 `down -v` 重建，主栈全 seed 数据无真实用户）。

## 三、最终方案（确切步骤 + 命令）

脚本：`agentic/tasks/202606202109-zod-facts-reseed-track1-live/reseed-zod-track1.sh`
**默认 dry-run（只读）；只有 `CONFIRM_RESEED=1` 才写库。由 HOST 运行。**

### 切片 0 —— 前置体检（脚本自动，只读）

1. `codescalpel-worker-ts` 在跑，且 `/opt/worker-ts/dist/index.js` 含 Track 1 标记
   （`packageKeyForRel`/`isExternalPath`/`isProjectSourceFile`，grep≥3）。**不满足则 fail-closed**
   （提示先重建 worker-ts 镜像——但实测已满足，grep=10）。
2. 无活跃（pending/processing）typescript job（避免撞车）。
3. 读出 zod 现有成功 job 的 `commit_hash`（= S3 源指纹），**复用**它作为新 job 的 commit_hash，
   保持 seed 幂等（重生成后仍只有"匹配指纹的成功 job"，下次重启 seed 不会再多建 job）。

### 切片 1 —— HOST 确认（dry-run 输出）

dry-run 打印 BEFORE 快照（坏状态）+ 将执行的确切 SQL，**不写库**。HOST 核对无误后再确认。

### 切片 2 —— 触发重生成（`CONFIRM_RESEED=1`，HOST 执行；本任务不执行）

```sql
INSERT INTO jobs (project_id, status, job_type, priority, language, commit_hash)
VALUES ('ba927a56-422f-4b14-ac05-af72bc28f7f1', 'pending', 'code_analysis', 5,
        'typescript', '83ababa28dd317612680948a21adf002:9735580');
SELECT pg_notify('job_ready_typescript', 'typescript');
```

- 表/列依据 `internal/models/job.go:66-85`（id/created_at/updated_at/attempts/progress 有默认值）。
- NOTIFY channel `job_ready_typescript` 依据 `pkg/queue/postgres_queue.go:215`
  `JobReadyChannel(lang)="job_ready_"+lang`、payload=language。
- worker 取 job（`postgres_queue.go:47-55`）只看 status+language+attempts，job_type 默认
  `code_analysis` 走代码分析路径。

### 切片 3 —— 等待与覆盖写（自动）

worker：S3 下载 zod 源 → 新 worker-ts 分析（按目录派包、排除 node_modules/lib）→
`WriteIRIncremental`（`worker.go:982`）：新目录包/文件 upsert；旧扁平 `source` 包与泄漏 lib
节点本轮未 emit → detectDeletions 打 `:Deleted`+`valid_to`（`writer.go:330-333`）退出活视图。
脚本轮询 jobs 最新行直到 `success`（`failed/timeout` 即 fail-closed）。

## 四、验证检查（确切 curl / SQL，重生成后跑）

脚本在 job 成功后自动取 AFTER 快照并断言；HOST 也可手动复核。判据 fail-closed。

### 4.1 多个真实 package（不再单一扁平包）

`GET /api/v1/projects/{zod}/graph/analysis/packages` →
统计 `file_count>0` 的真实目录包数。

- BEFORE：**1**（`source`，345 文件）
- 期望 AFTER：**≥ 2（实际应 ~30+）**——zod 是 monorepo，源目录约 36 个
  （`packages/zod/src`、`src/v3`、`src/v4`、`locales`、`packages/docs/...` 等）
- 判据：`real_packages >= MIN_REAL_PACKAGES`（默认 2，留足余量）

底层读模型对账：`pkg/graph/neo4j/analysis.go:150-160`
`MATCH (p:Package {project_id:$pid}) WHERE NOT p:Deleted ... RETURN p.qualified_name, count(file)`。

### 4.2 无 typescript/lib 泄漏（无 node_modules 文件）

`GET /api/v1/projects/{zod}/graph/code` → 扫描全部节点字符串，命中
`node_modules` 或 `typescript/lib/lib.` 即泄漏。

- BEFORE：**38 条**泄漏（lib.es5.d.ts / lib.dom.d.ts / lib.es2015.reflect.d.ts …）
- 期望 AFTER：**0**
- 同时 `analysis/packages` 里 path 含 `node_modules`/`typescript/lib` 的包数应 = 0
- 判据：`node_leak_count == 0 AND pkg_path_leak == 0`

依据：Track 1 `isProjectSourceFile` 排除 .d.ts / 源根外 / node_modules
（`index.ts:191-197`），读路径 `WHERE NOT n:Deleted` 隐藏旧泄漏节点。

### 4.3 正确的包归属（人工抽查）

`GET /api/v1/projects/{zod}/graph/analysis/package-contents?package=<某真实包>`
应看到该目录下的真实符号；`analyzedAt` 应更新为重生成时刻（不再 2026-05-28）。

### 4.4 （可选）直连 Neo4j read-only 对账

> 本机 cypher-shell 在调查时因 auth 锁定未跑通；HOST 若用 server 同一凭证可跑：

```cypher
// 真实目录包数（应 >1）
MATCH (p:Package {project_id:'<zod>'}) WHERE NOT p:Deleted
  AND EXISTS { MATCH (p)-[:CONTAINS]->(:File {project_id:'<zod>'}) }
RETURN count(p) AS real_packages;
// lib/node_modules 泄漏文件数（应 =0）
MATCH (f:File {project_id:'<zod>'}) WHERE NOT f:Deleted
  AND (f.qualified_name CONTAINS 'node_modules' OR f.qualified_name CONTAINS 'typescript/lib'
       OR f.name STARTS WITH 'lib.')
RETURN count(f) AS leaked_files;
```

## 五、兼容性 / 回滚 / 风险

- **兼容性**：只新增 1 行 job + 覆盖该 project 的 Neo4j 投影；不碰 schema、不碰别的 project。
  复用旧 commit_hash → seed 幂等不变。
- **回滚**：facts 是可复现 seed 数据、主栈无真实用户。最坏情形 `down -v` 重建栈即恢复（新 seed
  会再跑一次 = 同样的 Track 1 结果）。不需要单独备份。
- **增量写残留**：旧扁平包/lib 节点被标 `:Deleted` 仍物理留存（不影响活视图）。如需彻底清理，
  HOST 可在 review 后另跑 `ClearProject` 语义的全量重写，非本任务必需。
- **并发**：脚本前置校验"无活跃 typescript job"；worker `FOR UPDATE SKIP LOCKED` 天然防并发重复。

## 六、本任务边界（再次声明）

本任务**只**产出脚本 + 五件套文档，并对脚本做**只读 dry-run 校验**（已验证 BEFORE 坏状态、
前置体检、SQL 生成、commit_hash 复用均正确）。**切片 2/3/5（写 job、覆盖 Neo4j、AFTER 断言）
由 HOST 跑 `CONFIRM_RESEED=1` 执行**；本任务绝不执行。
