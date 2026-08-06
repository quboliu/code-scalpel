# 01 需求分析

- **task-id**：202607052338-backup-durability
- **级别**：A（运维数据保护；无代码/API 变更，纯 ops 脚本 + 部署工件）
- **来源**：架构评审「备份仅手动 PG、Neo4j 可再生假设规模化破产」、路线图 **P0-6**。

## 背景（取证厘清了「备份什么」）

现状 `ops/backup.sh` 只 pg_dump（手动）；Neo4j / MinIO 不备份，理由「可再生」。但：
- 图谱现已 **3.45M 节点**（真实积累），「丢了重跑所有分析」的恢复成本随规模线性上升；
- 「reanalyze 重建 Neo4j」**依赖 MinIO 源码归档还在**——而 MinIO 源码（1565 对象）**目前零备份**，是真正不可替代的输入。一旦 MinIO 卷损坏，PG 元数据在、但无源码可 reanalyze，图谱永久丢失。

**正确的备份对象 = 不可替代的输入**：PG 元数据 + MinIO 源码归档。Neo4j 派生图谱有此二者即可 reanalyze 重建（可选离线 dump 作快恢复，分期）。

## 目标

1. **PG**：pg_dump 保留（在线一致）+ 加保留策略（滚动保留 N 份）+ **可恢复性验证**（restore 到临时实例对账，而非只创建）；
2. **MinIO**：新增 `mc mirror` 备份 codescalpel 桶（源码归档，真正不可替代）+ 保留 + 完整性校验（对象数/校验和）；
3. **统一入口** `ops/backup-all.sh`（PG + MinIO + manifest + 保留）；
4. **opt-in 调度**：提供 systemd timer unit + 安装说明（不强制安装，尊重单机资源）；
5. **恢复 runbook**：restore 全链文档（PG restore + MinIO restore + reanalyze 重建 Neo4j）。

## 非目标

- 不做 Neo4j 离线 binary dump（需停机；PG+MinIO 已是恢复地板；快恢复 dump 分期）；
- 不做 PITR/WAL 归档（生产项，分期）；
- 不强制安装 timer（提供 unit + 文档，用户决定）。

## 影响范围

- 新增 `ops/backup-all.sh`、`ops/backup-minio.sh`、`ops/verify-restore.sh`、`deployments/systemd/*.{service,timer}`、`ops/README.md` 备份节；改 `ops/backup.sh`（加保留）。无应用代码变更。

## 约束与风险

- 备份/恢复脚本误删数据风险：verify-restore 必须打**临时实例**，绝不碰主栈 DB；MinIO mirror 是只读拉取，不改源桶；
- 保留策略删旧备份：只删本任务命名规则的备份文件，绝不碰其它。

## 验收标准

1. `backup-all.sh` 产出 PG dump + MinIO mirror + manifest；保留策略生效（超 N 份删最旧）；
2. **可恢复性验证**（真实）：PG dump restore 到一次性 PG 容器 → 表/行数对账与源一致；MinIO 备份对象数 = 源桶 1565；
3. systemd timer unit 语法合法（`systemd-analyze verify` 或等价）；
4. README 恢复 runbook 完整。
