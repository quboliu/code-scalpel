# 05 交付总结与闭环

> 任务：202606202109-zod-facts-reseed-track1-live
> 性质：调查 + turnkey 工具（豁免 live 改动，本任务不执行重生成）。状态：**已闭环（工具就绪，待 HOST 执行）**。

## 一、变更说明（本任务产出物）

仅在任务目录新增，不碰生产代码：

- `01-requirements.md` / `02-current-state.md` / `03-design.md` / `04-verification.md` / 本文 / `commands.md`
- `reseed-zod-track1.sh` —— 默认 dry-run 只读、`CONFIRM_RESEED=1` 才写、自动轮询 + fail-closed 验证

## 二、调查结论

1. **seed 机制**：zod facts 不是独立 facts 文件，而是部署 bootstrap seed 阶段建一个 typescript
   `code_analysis` job（`internal/bootstrap/seed_typescript_codeset.go` + `seed_demo_codeset.go:208-260`），
   worker-ts 跑一次写 Neo4j。幂等键 = "存在匹配 S3 源指纹的成功 job"（`seed_demo_codeset.go:233-243`），
   zip 不变 → 永不重跑 → 旧输出冻结（即"server 重启不重跑 worker"）。
2. **冻结的旧输出存哪**：在 Neo4j（project=zod 的图），不是某个 JSON。jobs 表里就 1 行 2026-05-28
   的成功 job，commit_hash=`83ababa28dd317612680948a21adf002:9735580`。
3. **重生成程序**：给 zod 直插 1 行 pending typescript job + `pg_notify('job_ready_typescript')`
   （绕过被 `oneof=go java python c cpp rust` 挡死的 `POST /analyze`，见 `pkg/api/job/dto.go:14`）。
   worker 自动 S3 下载 zod 源 → 新 worker-ts（按目录派包 + 排 node_modules/lib）→
   `WriteIRIncremental` 覆盖写、旧节点标 `:Deleted`。复用旧 commit_hash 保 seed 幂等。
4. **验证检查**：`GET /graph/analysis/packages`（真实包数 1→≥2）+ `GET /graph/code`（泄漏 38→0）。
   脚本自动断言，fail-closed。
5. **新 worker-ts 能否真跑在 zod 上**：**能，无硬阻塞**。源码在（`example/zod-3.25.76.zip`，已上传 S3）；
   新代码已在运行容器的 dist 里（grep=10，**无需重建镜像**）；唯一缺口是"再触发一次分析"，正是脚本所做。

## 三、live 实测坐实的坏状态（只读）

zod=`ba927a56-422f-4b14-ac05-af72bc28f7f1`：真实包 **1 个**（`source`，345 文件 0 函数）+
**38 条** `node_modules/typescript/lib/lib.*.d.ts` 泄漏 + analyzedAt=2026-05-28。三症状全中。

## 四、闭环验收

- 调查（seed 机制 file:line、重生成路径、验证检查）✅ 完成。
- 脚本 dry-run 只读跑通：前置体检 / BEFORE 坏状态 / SQL 生成 / commit_hash 复用全部正确，**未写库** ✅。
- 安全红线全部遵守：未 mutate 主 Neo4j、未 compose up/recreate、未 live 执行重生成、凭证未 echo/落盘、
  未派嵌套 subagent、未写 skills/、未 git commit ✅。

## 五、交给 HOST 的下一步（review 后执行）

```bash
cd agentic/tasks/202606202109-zod-facts-reseed-track1-live
bash reseed-zod-track1.sh                     # 再看一遍 dry-run（只读）
CONFIRM_RESEED=1 bash reseed-zod-track1.sh     # 确认后真正重生成 + 自动验证
```

期望结果：真实 package ~30+、泄漏 0、Track 1 在 zod 上 live 生效。

## 六、未完成项 / 已知边界

- 重生成的 live 执行 + AFTER 断言：**未执行**（按设计留给 HOST）。
- 旧 `:Deleted` 残留节点不物理清理（不影响活视图）；如需彻底清空可 HOST 另跑全量 `ClearProject` 重写。
- 直连 Neo4j cypher 对账脚本：本机 cypher-shell auth 锁定未跑通，已用 API 只读等价完成；cypher 版留 03 供 HOST 可选复核。
