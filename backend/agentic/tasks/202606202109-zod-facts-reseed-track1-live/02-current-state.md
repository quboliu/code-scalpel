# 02 现状分析：zod facts 今天怎么 seed 的

> 任务：202606202109-zod-facts-reseed-track1-live
> 性质：调查 + 工具（不做 live 库改动）。本文证据级，关键机制带 file:line。

## 一、结论速览

zod 的代码 facts **不是**一份独立的"固定 facts JSON"被直接灌进库，而是部署 bootstrap
在 seed 阶段**建一个 typescript 分析 job**，由 worker-ts 跑一次、把结果写进 Neo4j。那一次
（2026-05-28）跑的是**旧 worker-ts**，输出有缺陷；之后 seed 因幂等不再建新 job，worker
也就不再重跑，于是旧输出在 Neo4j 里**被冻结**至今。

新 worker-ts（Track 1 修复）的代码**已经在运行中的容器镜像里**（dist 已含修复），但 zod
的 facts 仍是旧的——差的只是"再触发一次分析"。

## 二、seed 机制（file:line 证据）

### 2.1 zod 的 demo 规格

- `internal/bootstrap/seed_typescript_codeset.go:11` — `TypescriptDemoProjectName = "zod (default sample)"`
- 同文件 `:13-21` — `typescriptDemoCodesetSpec`：`Language="typescript"`、`ArchiveFile="zod-3.25.76.zip"`、`SourceRef="v3.25.76@463f03..."`
- 源码 zip 预置在仓库 `example/zod-3.25.76.zip`（compose 只读挂到容器 `/app/example`，见
  `internal/bootstrap/seed_demo_codeset.go:24-28` `defaultExampleDir = "/app/example"`）

### 2.2 seed 不是"灌 facts"，是"建 job"

`internal/bootstrap/seed_demo_codeset.go` 的 `ensureDemoCodesetFromLocalArchive`：

1. `:102` `ensureDemoProject` — 建/补 zod 的 `projects` 行
2. `:109-114` `ensureLocalDemoSource` — 把 `zod-3.25.76.zip` 上传到 S3（object key =
   `s3.GenerateProjectSourcePath(projectID)`）
3. `:116-120` `ensureDemoJob` — **建一个 `pending` 的 code_analysis job**，并 `NotifyJobReady`

`ensureDemoJob`（同文件 `:208-260`）的**幂等键**就是"冻结"的根因：

- `:233-243`：如果已存在一个 `status=success` 且 `commit_hash == sourceFingerprint` 的 job，
  **直接 return，不再建新 job**。
- `:224-231`：`sourceFingerprint = "<etag>:<size>"`，即 S3 源 zip 的指纹。zip 不变 → 指纹不变
  → 每次 server 重启 seed 都命中这条幂等，**永不重跑 worker**。

> 即"server 重启不重跑 worker"的代码出处。facts 冻结 = "已有匹配指纹的成功 job" 这条幂等。

### 2.3 worker 怎么把 job 变成 Neo4j facts

- 取 job：`pkg/queue/postgres_queue.go:47-55`
  `SELECT * FROM jobs WHERE status='pending' AND language=? AND attempts<3 ... FOR UPDATE SKIP LOCKED`
  （**只按 status+language 过滤，不看 job_type**）。typescript worker 起容器时 `LANGUAGE=typescript`
  （`deployments/docker-compose.yml:560`）。
- 跑分析：`pkg/worker/worker.go:900-933` — 从 S3 下载源 zip→解压→`selectedAnalyzer.Analyze(ctx, tempDir)`。
  typescript analyzer 即 `pkg/analyzer/typescript/analyzer.go:70`：
  `exec node /opt/worker-ts/index.js --source <dir> --emit proto`，读 stdout 的 IR proto。
- 写 Neo4j：`pkg/worker/worker.go:982` 调 **`WriteIRIncremental`**（增量写，不是全量 `WriteIR`）。
  增量写三阶段（`pkg/graph/neo4j/writer.go:82-117`）：① upsert 节点 ② 重建边
  ③ **detectDeletions**：本轮没再 emit 的旧节点被打 `:Deleted` + `valid_to`
  （`writer.go:330-333`）。读路径一律 `WHERE NOT n:Deleted` 过滤（如 `analysis.go:151`、
  `code_display_projection.go:227`、`client.go:87`）。

> 含义：重跑新 worker 后，旧的扁平 `source` 包与泄漏的 lib 文件**不会被物理删除**，而是被标
> `:Deleted`、退出"活"视图；用户经 API 看到的就是干净的新结果。

### 2.4 API 触发分析的路径被 oneof 挡死（关键约束）

`POST /api/v1/projects/{id}/analyze`（`pkg/api/job/handler.go:39,210`）的请求体校验：

- `pkg/api/job/dto.go:14` — `Language string ... binding:"required,oneof=go java python c cpp rust"`

**`typescript` / `javascript` 不在白名单**。所以经 API 触发 zod（typescript）重分析会被
gin binding 在进 handler 前挡成 400。seed 是用 gorm 直插 job 行（绕过 DTO 校验）才能建
typescript job。→ 重生成的触发不能走这个 API（除非改 DTO+重建 server）。

`force` 标志（`dto.go:15`、service `:110-121`）能跳过"源未变"的 409 冲突，但前提是先过
oneof，对 typescript 无用。

## 三、live 实测：当前坏状态（只读 curl + psql 证据）

API `http://localhost:8080/api/v1`，登录 admin（token 只走 shell，未落盘/未打印）。

- zod 项目：`id = ba927a56-422f-4b14-ac05-af72bc28f7f1`，name=`zod (default sample)`，language=typescript
- jobs 表（只读 psql）：**仅 1 行** job
  `status=success, job_type=code_analysis, language=typescript,
   commit_hash=83ababa28dd317612680948a21adf002:9735580, created_at=2026-05-28 09:42:54`
  → 印证"一次性旧输出 + 冻结"。
- `GET /graph/analysis/packages`：返回 136 个 package，但其中
  - **只有 1 个**是真实目录包（file_count>0）：`source`，**files=345，funcs=0** ← 单一扁平包症状
  - 其余 135 个是 `externalPackage` 给 import 造的外部桩（如 `../core/checks.js`，file_count=0）
- `GET /graph/code`（投影，用户实际所见的"活"视图）：3021 个节点，扫描出
  **38 条 node_modules/typescript-lib 泄漏字符串**，样例：
  `../../../opt/worker-ts/node_modules/typescript/lib/lib.es5.d.ts`、`lib.dom.d.ts`、
  `lib.es2015.reflect.d.ts` —— TS 编译器自带的 lib.*.d.ts 被当成 zod 项目文件，挂进扁平
  `package:source`。projection `analyzedAt=2026-05-28T09:43:23Z`。

> 三项症状全部坐实，且与任务描述一致：345 文件单一扁平包 + typescript/lib 泄漏 + 冻结旧输出。

## 四、新 worker-ts 能否真跑在 zod 上（阻塞评估）

- **源码**：`example/zod-3.25.76.zip` 在仓库内，seed 已上传到 S3；worker 跑时从 S3 下载。✅ 不缺源码。
- **新代码已部署**：容器 `codescalpel-worker-ts` 在跑（Up 4h，比其它 worker 的 21h 新），
  `docker exec` 读 `/opt/worker-ts/dist/index.js` 含 Track 1 标记
  （`packageKeyForRel`/`isExternalPath`/`isProjectSourceFile`，grep=10）。✅ **无需重建镜像**。
  - Track 1 实现位置：`deployments/docker/worker-ts/index.ts`
    `:62`(SKIP_DIRS 含 node_modules)、`:135-186`(按目录 `packageKeyForRel` 派包)、
    `:191-197 isProjectSourceFile`(排 .d.ts/源根外/node_modules)、`:665-680`(`isExternalPath`/`packageKeyForRel`)。
    红绿测：`deployments/docker/worker-ts/test/package-ownership.test.js`、
    `pkg/analyzer/typescript/analyzer_ownership_test.go`。
- **唯一缺口**：没有"再触发一次分析"。seed 幂等 + 无活跃 job → 必须人工建一个新的 pending
  typescript job（绕过被 oneof 挡死的 API）。这正是本任务脚本要做的事。

→ **无硬阻塞**。重生成 = 给 zod 插一个 pending typescript job + NOTIFY，worker 自动跑新代码、
覆盖写 Neo4j（增量写 + 旧节点标 Deleted）。
