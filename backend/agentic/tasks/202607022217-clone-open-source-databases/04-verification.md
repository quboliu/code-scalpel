# 04 验证记录

## 文档信息

- Task ID: 202607022217-clone-open-source-databases
- 需求标题: 汇总开源数据库清单并逐个获取到 seed-assets/codesets
- 日期: 2026-07-02
- 负责人: Codex

## 1. 验证范围

- 验证 Markdown 清单已落盘。
- 验证 `seed-assets/codesets/` 下所有清单条目均存在本地源码目录。
- 验证 Git 获取项可读取 HEAD，官方归档获取项目录非空。
- 验证外部源码目录不会被父仓库误提交。

## 2. 实际验证命令与结果

| 验证项 | 命令/方式 | 结果 |
| --- | --- | --- |
| 目录完整性 | 逐项检查 33 个目录 | 通过，`present=33`，`missing=0` |
| Git 项校验 | 对 Git 目录执行 `git rev-parse --short HEAD` | 通过，27 个 Git 浅克隆目录均可读取 HEAD |
| 归档项校验 | 检查目录存在且非空 | 通过，6 个官方源码归档目录均非空 |
| 磁盘占用 | `du -sh .` | `codesets/` 当前约 11G |
| 父仓库状态 | `git status --short` | 通过，外部源码目录已被 `seed-assets/codesets/.gitignore` 忽略 |

## 3. 完成清单

- Git 浅克隆目录 27 个：PostgreSQL、MariaDB、SQLite、TiDB、OceanBase、DuckDB、Apache Doris、StarRocks、Apache Cassandra、Apache HBase、Apache CouchDB、FerretDB、OpenSearch、RisingWave、QuestDB、TimescaleDB、Milvus、Qdrant、Chroma、LanceDB、Neon、SurrealDB、Gel、TiKV、PD、TiFlow、TiDB Operator。
- 官方源码归档目录 6 个：MySQL Community、openGauss、ClickHouse、MongoDB、openEuler kernel、TiFlash。

## 4. 特殊说明

- MySQL 使用 MySQL Community Server 8.4.10 LTS 官方源码包，而不是 GitHub trunk 归档；原因是 GitHub codeload 不支持续传，且 trunk 包下载中途被后置。
- openGauss 两次 Git clone 均因 Gitee TLS 传输中断失败，最终使用 Gitee 官方 `master` 归档补齐。
- MongoDB、ClickHouse、TiFlash、openEuler 使用官方源码归档目录，不含 `.git` 历史。
- `openEuler` 不是数据库，本任务按数据库生态运行环境代表条目处理。

## 5. 验证结论

验收通过。清单已落盘，所有 33 个源码目录均已存在于 `seed-assets/codesets/`，缺失数为 0。

