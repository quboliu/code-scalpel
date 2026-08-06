# 04 验证说明

> 任务：202606202109-zod-facts-reseed-track1-live
> 本任务只对脚本做**只读 dry-run 校验**；真正的重生成 + AFTER 断言由 HOST 跑
> `CONFIRM_RESEED=1` 执行。

## 一、本任务已执行的验证（只读，不 mutate）

### 1.1 seed 机制证据核对 → 通过

- 已逐条核对 file:line（见 02），seed = 建 job 非灌 facts，幂等键 = 匹配指纹的成功 job。
- live psql 只读：zod 仅 1 行 success job（2026-05-28），印证冻结。

### 1.2 新代码已部署 → 通过

- `docker exec codescalpel-worker-ts grep ... /opt/worker-ts/dist/index.js` → Track 1 标记 grep=10。
  → 无需重建镜像。

### 1.3 脚本 dry-run（只读，CONFIRM_RESEED 未设）→ 通过

实跑 `bash reseed-zod-track1.sh` 输出：

```
[OK] worker-ts 运行中，dist 含 Track 1 标记（grep=10）
[OK] 无活跃 typescript job
zod 现有成功 job commit_hash（复用）：83ababa28dd317612680948a21adf002:9735580
[BEFORE] all_packages=136 real_packages=1 node_count=3021 node_leak_count=38 analyzed_at=2026-05-28T09:43:23Z
   top real packages: files=345 funcs=0 'source'
   node leak samples: .../opt/worker-ts/node_modules/typescript/lib/lib.es5.d.ts, lib.dom.d.ts, lib.es2015.reflect.d.ts ...
=== DRY-RUN（未写库）===
将要执行的写操作（仅在 CONFIRM_RESEED=1 时运行）：
  ... INSERT INTO jobs (...,'typescript','83ababa28...:9735580'); SELECT pg_notify('job_ready_typescript','typescript');
```

校验点全部正确：① 前置体检通过 ② 正确呈现 BEFORE 坏状态（1 扁平包 345 文件 + 38 泄漏）
③ 复用旧 commit_hash 保幂等 ④ 生成正确 SQL ⑤ **未写任何库**（dry-run 默认停手）。

> 备注：node_leak_count 在不同读取间会 38/41 轻微浮动（投影采样预算所致），不影响判据
> （AFTER 判据是严格 ==0）。

## 二、HOST 执行重生成后应得到的结果（期望，未由本任务执行）

跑 `CONFIRM_RESEED=1 bash reseed-zod-track1.sh`，期望：

| 指标 | BEFORE | 期望 AFTER | 判据 |
| --- | --- | --- | --- |
| 真实目录 package（file_count>0） | 1（`source`） | ~30+（≥2） | `real_packages >= 2` |
| node_modules/typescript-lib 泄漏 | 38 | 0 | `node_leak_count == 0` |
| package path 含 node_modules/lib | 0 | 0 | `pkg_path_leak == 0` |
| analyzedAt | 2026-05-28 | 重生成时刻 | 人工抽查 |

脚本在 job `success` 后自动断言这些判据，不达标 `[FAIL]` 非零退出（fail-closed）。

## 三、未执行项（明确边界）

- 切片 2/3/5（写 pending job、worker 覆盖写 Neo4j、AFTER 断言）：**未执行**，留给 HOST。
- 直连 Neo4j cypher 对账：调查时本机 cypher-shell auth 锁定未跑通（server 用自身凭证正常）；
  已改用 API 只读路径完成等价验证，cypher 版本作为 HOST 可选复核留在 03。
