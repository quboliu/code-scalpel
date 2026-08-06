# 02 现状分析

- **task-id**：202607051601-security-baseline

## Secret 链路

- `internal/config/config.go:301-305`：`JWTConfig{Secret env:"JWT_SECRET" envDefault:"your-secret-key-change-in-production"}`；
- `config.go:264`：`HocuspocusConfig.JWTSecret env:"HOCUSPOCUS_JWT_SECRET" envDefault:""`（compose 194/254 行两处传 `${HOCUSPOCUS_JWT_SECRET:-dev-secret-change-me}`，server 与 hocuspocus 容器必须同值）；
- `config.go:207`：`Environment env:"ENVIRONMENT" envDefault:"development"`（compose 硬编码 development）；
- `config.go:333 Load()`：唯一加载入口，`cmd/server/main.go:51` 与 `cmd/worker/main.go` 均走它；已有 `EmbeddingConfig.Validate()`（config.go:65）先例，但 Load() 不做全局安全校验；
- `internal/config/config_test.go` 存在，可扩展。

## CORS 链路

- `pkg/api/middleware/cors.go`：`DefaultCORSConfig()` 返回 `AllowOrigins: ["*"]`；`CORS()` 对 `*` **回显请求 Origin**（:47-48）；`AllowCredentials: false`（好）；preflight 一律 204；自写 `itoa()`（:76-86，应换 strconv）；
- `pkg/api/router.go:102`：`engine.Use(middleware.CORS(middleware.DefaultCORSConfig()))` 硬编码，不读 cfg；Router 持有 cfg（NewRouter 可取）；
- 无任何 CORS 相关配置项与测试（middleware 目录仅 bench_test.go）。

## Zip 解压链路

- `pkg/worker/zip.go`（75 行）：`extractZip` zip-slip 防护正确（Clean+prefix）；`extractFile` 用 `io.CopyN(outFile, rc, 500MB)`——**到达上限时 CopyN 返回 nil，超大文件被静默截断**，无报错、无总量/文件数/比率检查；
- 调用点：`pkg/worker/worker.go` downloadSource → extractZip（分析主链路唯一批量解压点）；
- `pkg/api/files/service.go` 三处 `zip.OpenReader` 均为按 index 随机读单条目（预览），非批量解压；
- worker 无 zip 相关测试文件。

## 扫描阻断现状

- backend `.github/workflows/security.yml`：Trivy `exit-code: 0`（仅 schedule 触发、仅 server 镜像）；npm audit 已在 A7 随 frontend-security job 删除；
- frontend `.github/workflows/security.yml`：`npm audit --omit=dev || true`；
- 两仓库 workflow 当前全部 `disabled_manually`（A7 用户裁决），改定义不影响现状、接入 runner 后生效。

## TLS

- `cmd/server/main.go:474` 纯 `http.Server.ListenAndServe`；全仓无 TLS 终结配置与反代示例；前端同样明文 3000。

## 部署面

- compose `server` 服务 env：`JWT_SECRET=your-development-secret-key-change-in-production`（:167 弱字面量）、`ENVIRONMENT=development`（:147）；无 CORS env；
- 用户实际访问 origin 有两种可能：`http://localhost:3000` 与 `http://192.168.67.3:3000`（compose :161 MINIO_PUBLIC_ENDPOINT 硬编码该 VM IP，说明存在局域网访问路径）。
