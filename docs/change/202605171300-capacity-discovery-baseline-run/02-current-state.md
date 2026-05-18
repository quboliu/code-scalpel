# 现状分析

## 文档信息

- Task ID: 202605171300-capacity-discovery-baseline-run
- 日期: 2026-05-17

## §2.1 工具就绪情况（命令 1 `inventory`）

| 工具 | 状态 | 备注 |
| --- | --- | --- |
| `k6` | ❌ → ✅（由用户安装） | 本机 ARM64 Linux，走 dl.k6.io deb 仓库 |
| `docker` 29.2.0 | ✅ | |
| `docker compose` v5.0.2 | ✅ | |
| `jq` 1.7 | ✅ | |
| `python3` 3.13.5 | ✅ | |
| `curl` 8.14.1 | ✅ | |
| `git` 2.47.3 | ✅ | |

## §2.2 docker-compose 服务清单（命令 2 `grep deployments/docker-compose.yml`）

14 个服务：postgres / neo4j / minio + 1 mc init + 1 alpine init / server / worker × 4（go/java/rust/generation） / frontend / cli / prometheus / grafana / plantuml-server / d2-renderer。

已构建的 docker 镜像（命令 3 `docker images | grep code-scalpel`）：

```
code-scalpel-server:latest       (49.5MB, **未含 α 改动**)
code-scalpel-worker:latest       (1.74GB)
code-scalpel:latest
code-scalpel-d2-renderer:latest
```

**关键**：server 镜像构建时间早于 α 提交（commit `144cb46`），不含 `pkg/storage/s3/client.go` 的 S3 埋点。本任务**必须先 `make docker-build`** 重 build server，否则 panel 503 仍为空，panel 701 受影响较小（worker 镜像若也老旧会影响）。

## §2.3 关键 API（β 02 §2.4 复述，setup-projects.sh 需调）

| 用途 | 方法 + 路径 | 关键参数 |
| --- | --- | --- |
| 注册 | POST `/api/v1/auth/register` | email / password (≥8) / display_name |
| 登录 | POST `/api/v1/auth/login` | email / password → `{token, user}` |
| 当前用户 | GET `/api/v1/auth/me` | Bearer token |
| 建项目 | POST `/api/v1/projects` | name / visibility (`public`\|`private`) / source_type (`zip_upload`) / language |
| 申请上传 | POST `/api/v1/projects/:id/upload-url` | → `{upload_url, object_key, expires_in}` |
| 真上传 | PUT `<presigned_url>` （直传 MinIO） | binary body |
| 确认上传 | POST `/api/v1/projects/:id/upload-complete` | `{object_key}` → 校验 MinIO 存在 |
| 触发分析 | POST `/api/v1/projects/:id/analyze` | → 排队等 worker |
| 图查询 | GET `/api/v1/projects/:id/graph/catalog` | — |

## §2.4 β 发现的设计缺陷（继承到 γ）

`capacity_a_storage.js` 当前实现对预存 project 发 ConfirmUpload，但 `pkg/api/upload/service.go:94` 的 ConfirmUpload 实际会调 `ObjectExists` (StatObject) 去 MinIO 验证。即：

- 若该 project 的 source.zip **从未真上传过** → 404 `ErrObjectNotFound`，剧本走错误路径
- 若 **已上传过一次** → ConfirmUpload 返回 200，但只是 idempotent 命中，**不增加存储**

所以剧本 A 当前测的不是"存储容量上限"，而是"ConfirmUpload 在已有对象上反复执行的吞吐"。这与原始业务问题（项目数上限）不匹配。

### 处理路径决策（γ 阶段定）

| 选项 | 选择 |
| --- | --- |
| (a) 跳过 A，γ 只跑 B/C/D，A 留独立修复任务 | **本任务选 (a)**，γ 完成后立刻开 `202605171XYZ-capacity-a-redesign` |
| (b) γ 内修剧本 A：每次迭代 `POST /projects` + 真 PUT + ConfirmUpload | 工作量大且需要 k6 binary upload；γ 跑测目标会被拖累 |

## §2.5 已有 / 缺失的资产

| 项 | 状态 | 备注 |
| --- | --- | --- |
| 4 个 k6 剧本 | ✅（β） | A 有设计缺陷 |
| 拐点检测 | ✅（β） | 30% 阈值待校准 |
| 语料下载 | ✅（β） | 未真跑过 |
| Grafana 面板 203/503/701 | ✅（α） | 真实数据未验证 |
| Prometheus 抓取配置 | ✅（v1） | 抓 server + workers |
| `setup-projects.sh` | ❌ | 本任务 §3.3 新增 |
| `docs/perf-capacity-baseline.md` | ❌ | 本任务最终产出 |
| 真跑测的 CSV / 拐点 JSON | ❌ | 本任务跑测后产出 |

## §2.6 本机硬件 fingerprint（命令 4 `uname -a` + `nproc` 等，跑测时一并落到 baseline）

本任务跑测时执行以下命令把硬件 fingerprint 写入 `docs/perf-capacity-baseline.md`：

```bash
uname -a
nproc
free -h
df -h
docker info | grep -iE "cpus|memory|version"
```
