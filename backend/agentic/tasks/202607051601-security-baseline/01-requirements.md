# 01 需求分析

- **task-id**：202607051601-security-baseline
- **级别**：**P**（鉴权 secret 校验、CORS、上传解压防护、部署配置——安全红线变更）
- **来源**：2026-07-05 架构评审红线 **R3**（安全默认值）、**R5**（zip 炸弹防护不完整）、一步到位项 **A5**。

## 背景

1. `JWT_SECRET` 有弱默认值 `your-secret-key-change-in-production`（config.go:302），compose 又传另一个弱字面量 `your-development-secret-key-change-in-production`；`HOCUSPOCUS_JWT_SECRET` compose 默认 `dev-secret-change-me`。任何生产部署忘配即裸奔。
2. CORS 中间件 `AllowOrigins: ["*"]` 且对 `*` 回显请求 Origin（router.go:102 硬编码 `DefaultCORSConfig()`，完全不走配置）。
3. worker 解压仅有 zip-slip 防护 + 单文件 500MB 上限，且 `io.CopyN` 达到上限时**静默截断而非报错**（zip.go:68——超限文件被截断后照常分析，产出损坏结论）；无总解压量、文件数、压缩比限制。
4. 依赖/镜像扫描不阻断：backend Trivy `exit-code: 0`；frontend `npm audit || true`。
5. 仓库未提供任何 TLS 终结参考配置。

## 目标

1. **secret 硬门**：弱默认字面量任何环境拒绝启动；生产环境空/短 secret 拒绝启动；开发环境空值生成随机临时 secret 并大声告警；
2. **CORS 白名单**：origin 精确匹配显式白名单（配置驱动），废除 `*` 回显；生产配 `*` 拒绝启动；
3. **zip 解压加固**：总解压量 / 文件数 / 单文件大小 / 压缩比四重限制，超限**报错拒绝**（修复静默截断 bug），全部可配置；
4. **扫描转阻断**：Trivy exit-code 1；npm audit 去 `|| true`（audit-level=high）——workflow 当前虽禁用，定义先行，接入 runner 即生效；
5. **TLS 参考反代**：`deployments/reverse-proxy/` 提供 Caddy + nginx 双参考配置与华文说明（不接入默认 compose）。

## 非目标

- secret 进 Vault/SOPS（记后续项，本任务只堵默认值）；
- 授权层收敛（A3）；限流分布式化（A8）；
- files 预览路径的单条目读取加固（本次核查确认其为随机读单条目、风险面小，若发现无上限读取则记录移交）。

## 用户故事

- 作为运维，把镜像部署到生产时若忘配 JWT_SECRET，服务拒绝启动并给出明确报错，而不是带着公开已知的 secret 上线；
- 作为用户，上传恶意构造的 zip（炸弹/超量），分析任务明确失败并说明原因，不拖垮 worker 也不产出截断的错误分析。

## 影响范围

- `internal/config/config.go`（新增校验与配置项）、`cmd/server/main.go` 与 `cmd/worker/main.go`（校验生效点）、`pkg/api/middleware/cors.go`、`pkg/api/router.go`、`pkg/worker/zip.go`、`deployments/docker-compose.yml`（server env）、两仓库 security.yml、新增 `deployments/reverse-proxy/`。

## 约束与风险（P 级）

- compose JWT_SECRET 换值 → 现有 dev 栈已签发 token 全部失效（重新登录即可，需在交付说明中提示）；
- CORS 从 `*` 收紧 → 若用户从未列入白名单的 origin 访问（如局域网 IP），前端会挂——compose 默认白名单必须同时含 `http://localhost:3000` 与 `http://192.168.67.3:3000`（后者是 MINIO_PUBLIC_ENDPOINT 暗示的实际访问 IP）；
- zip 限制过紧 → 正常大仓被拒——默认值取宽松档（总量 2GiB / 10 万文件 / 压缩比 200:1 且仅对 >10MiB 条目启用比率检查）且全部可配置。

## 验收标准

1. 弱默认 secret 启动 → 进程退出非零并输出明确错误（一次性容器实测）；
2. dev 空 secret 启动 → 正常启动 + WARN 日志（实测）；
3. CORS：白名单内 origin preflight 返回正确 `Access-Control-Allow-Origin`；白名单外 origin 无 CORS 头（curl 实测两种）；
4. zip 四类超限 fixture 单测全部报错拒绝（含超限截断回归测试）；正常包通过；
5. `go build ./...` + 相关包测试全绿；主栈重建部署后 `/health` 正常、前端登录路径可用。
