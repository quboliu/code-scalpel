# 03 方案设计

- **task-id**：202607051601-security-baseline
- **分工**：架构与函数级 spec 由 Claude 制定（本文档），实施派 codex，安全核心（校验器/CORS/zip）Claude 逐行 review + opus subagent 独立安全二审。

## 切片 1：secret 硬门（internal/config + cmd）

1. `JWTConfig.Secret` 的 `envDefault` 改为空串；
2. config.go 新增包级弱默认清单与安全校验：
   ```go
   var weakSecretLiterals = []string{
       "your-secret-key-change-in-production",
       "your-development-secret-key-change-in-production",
       "dev-secret-change-me",
   }
   func (c *Config) ValidateSecurity() error   // Load() 尾部调用，返回 error 即启动失败
   ```
   规则（fail-closed）：
   - `JWT.Secret` 命中弱默认清单 → **任何环境**报错（compose 同 PR 换值，开箱不破坏）；
   - `Environment == "production"`（或非 development/test）：`JWT.Secret` 为空或 `len < 32` → 报错；`Hocuspocus.JWTSecret` 非空但命中弱清单或 `len < 32` → 报错；CORS 白名单含 `*` → 报错；
   - `Environment == "development"`：`JWT.Secret` 为空 → 用 `crypto/rand` 生成 48 字节 base64 临时 secret 写回 cfg，`slog.Warn`（提示重启后 token 失效、生产必须显式配置）；
3. 校验在 `Load()` 内部收口（server 与 worker 双入口自动生效，无需改 main）。

## 切片 2：CORS 白名单（middleware + router + config）

1. config 新增：`CORSAllowedOrigins []string env:"CORS_ALLOWED_ORIGINS" envSeparator:"," envDefault:"http://localhost:3000"`（挂 ServerConfig 或顶层，与现有风格一致）；
2. `cors.go` 重写匹配逻辑：
   - 删除「`*` 回显 Origin」分支：显式配置 `*` 时输出静态 `Access-Control-Allow-Origin: *`（且此时禁止 credentials——现本就 false）；
   - 其余仅**精确匹配**白名单（对 origin 做小写化与去尾斜杠规范化后比较）；
   - 命中才输出 CORS 头；一律输出 `Vary: Origin`；preflight 保持 204；
   - `itoa()` 删除，改 `strconv.Itoa`；
3. `router.go:102` 改为从 `r.cfg` 构造：`middleware.CORS(middleware.CORSConfig{AllowOrigins: cfg.Server.CORSAllowedOrigins, ...其余沿用现默认})`；`DefaultCORSConfig()` 保留但改为返回 localhost:3000 白名单（不再 `*`），仅测试/兜底用；
4. compose server env 增 `CORS_ALLOWED_ORIGINS=http://localhost:3000,http://192.168.67.3:3000`。

## 切片 3：zip 解压加固（pkg/worker/zip.go）

1. 新增 `ZipLimits` 配置（config.go WorkerConfig 内）：

   | env | 默认 | 含义 |
   | --- | --- | --- |
   | `WORKER_ZIP_MAX_TOTAL_BYTES` | 2147483648（2GiB） | 累计解压字节上限 |
   | `WORKER_ZIP_MAX_FILES` | 100000 | 条目数上限 |
   | `WORKER_ZIP_MAX_FILE_BYTES` | 524288000（500MiB） | 单文件上限（沿用现值） |
   | `WORKER_ZIP_MAX_RATIO` | 200 | 压缩比上限，仅对声明解压后 >10MiB 的条目检查 |

2. `extractZip(src, dest string, limits ZipLimits) error`（签名变更，调用点 worker.go 同步传 cfg）：
   - 进循环前检查 `len(r.File) > MaxFiles` → 报错；
   - 每条目：声明 `UncompressedSize64 > MaxFileBytes` → 报错；声明值 >10MiB 且 `UncompressedSize64 / max(CompressedSize64,1) > MaxRatio` → 报错；
   - **声明值不可信**，实际写出用 `io.CopyN(out, rc, remaining+1)`：若拷贝字节数 > 该条目允许值或使累计超 `MaxTotalBytes` → 删除半成品文件并报错（**修复静默截断**：超限必须失败，绝不截断继续）；
   - 累计计数器跨条目累加；
   - 所有错误信息带上限值与触发条目名（用户可读）。
3. 新增 `pkg/worker/zip_test.go`：内存构造 fixture——① 正常小包通过；② 文件数超限；③ 声明超大单文件；④ **声明撒谎**（header 写小、实际数据大）触发实际写出超限（截断 bug 回归测试）；⑤ 高压缩比炸弹；⑥ zip-slip 回归（`../evil`）；⑦ 总量超限（多文件累计）。全部断言返回 error 且 dest 无残留半成品。

## 切片 4：扫描转阻断（codex 机械改）

- backend security.yml：Trivy `exit-code: 0` → `1`（注释更新：CRITICAL/HIGH 即红）；
- frontend security.yml：`npm audit --omit=dev || true` → `npm audit --omit=dev --audit-level=high`（低危不阻断、高危红），删除旧注释换新说明。

## 切片 5：TLS 参考反代（codex 起草，Claude review）

- 新增 `deployments/reverse-proxy/`：`Caddyfile.example`（自动 ACME，反代 8080 API + 3000 前端 + 1234 WS）、`nginx.conf.example`（同拓扑，含 WS upgrade 头）、`README.md`（华文：为什么应用内不做 TLS、生产前置终结、如何配 CORS_ALLOWED_ORIGINS 与之配合）。不接入默认 compose。

## 候选方案对比（关键决策）

| 决策 | 选定 | 弃选与理由 |
| --- | --- | --- |
| 弱 secret 处理 | 弱默认清单全环境拒绝 + prod 空/短拒绝 + dev 空值随机 | 「仅 prod 校验」弃——弱字面量在任何环境都是已知公开值；「dev 也拒绝空值」弃——破坏开箱体验且 dev 随机无实害 |
| CORS `*` | 精确白名单，`*` 仅显式配置且 prod 拒绝 | 「正则/通配子域」弃——本阶段无多租户域名需求，精确匹配最不易错 |
| zip 超限 | 报错拒绝整个任务 | 「跳过超限文件继续」弃——部分解压产出误导性分析结论，违反 fail-closed |

## 兼容性

- `extractZip` 签名变更：仓内唯一调用点 worker.go 同步改，无外部消费者；
- compose JWT_SECRET 换强随机值：dev 栈已签发 token 失效一次（重新登录），无数据影响；
- CORS 收紧：compose 白名单覆盖两个已知访问 origin；其它 origin 用户须自行加配置（README 反代文档说明）。

## P 级附加

- **风险评估**：最大风险为 CORS 收紧误伤未知访问路径（缓解：默认白名单含两已知 origin + 部署后浏览器实测）与 zip 限制误伤正常大仓（缓解：宽松默认 + 全可配 + 错误信息自解释）；
- **回滚**：单 commit revert + `docker compose up -d --build server worker` 即可；配置层回滚可临时设 `CORS_ALLOWED_ORIGINS=*`（dev）与调大 zip 上限——无 schema/数据变更；
- **灰度**：单机 dev 栈无灰度面；生产化后此包应随 Phase 0 环境分离一起进 prod profile；
- **监控**：启动失败在容器日志一目了然；zip 拒绝走既有 job failed 状态与错误信息；CORS 拒绝无服务端指标（浏览器侧现象），部署后用 curl 双 origin 实测补偿。

## 验证方案

1. 单测：config 校验矩阵（弱默认/空/短/dev 随机）、CORS 匹配矩阵（命中/未命中/`*`/规范化）、zip 七类 fixture；
2. `go build ./...` + `go vet` + 相关包 `go test`；
3. 一次性容器（`--rm`）实测：弱 secret 启动退出非零；
4. 主栈重建部署（server+worker），`/health` 200；
5. curl 症状级：白名单内/外 origin 的 preflight 与实际 GET 各一组；
6. 前端浏览器路径：登录 + codesets 列表正常（frontend-verify 简化冒烟）。
