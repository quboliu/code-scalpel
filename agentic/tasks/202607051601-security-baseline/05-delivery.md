# 05 交付总结与闭环

- **task-id**：202607051601-security-baseline
- **状态**：已闭环（评审红线 R3 + R5 清账，A5 完成）

## 变更说明

1. **secret 硬门**（`internal/config/config.go`）：`ValidateSecurity()` 在 `Load()` 收口——4 个已知弱默认字面量（JWT×2 / hocuspocus / internal token）**任何环境拒绝启动**；production 下 JWT 空/短于 32、hocuspocus/internal token 非空但弱/短、CORS 含 `*` 全部拒启；development 空 JWT 用 crypto/rand 生成临时 secret + 告警。`JWT_SECRET` 的 envDefault 清空。
2. **CORS 白名单**（`pkg/api/middleware/cors.go` + `router.go`）：废除 `*` 回显，精确匹配 + 来访/白名单双侧规范化，恒输出 `Vary: Origin`，credentials 防 `*` 组合，配置驱动（`CORS_ALLOWED_ORIGINS`）。
3. **zip 解压加固**（`pkg/worker/zip.go`）：文件数 / 声明大小 / 压缩比（>10MiB 才启用，防误杀）/ 实际写出四重限制，全部可配置（`WORKER_ZIP_*`）；**修复静默截断 bug**（原 CopyN 到上限返回 nil，超大文件被截断后照常分析）；三态错误语义（超限 / 条目与声明不符 / 普通失败）+ 半成品清理 + Zip64 溢出守卫 + setuid 位剥离。
4. **compose 去弱字面量**：三个 secret 改 `${VAR:-}` 透传（真值在 gitignored `.env`，已生成强随机值——不回显不入库）；新增 CORS 白名单默认含 localhost 与局域网 IP 两个已知前端 origin；新增 `deployments/.env.example`（含 `ENVIRONMENT=production` 总开关指引）。
5. **扫描转阻断**：backend Trivy `exit-code: 1`；frontend `npm audit --audit-level=high`（独立 commit `06b5fab`，已知 13 个 high 传递依赖漏洞记账，恢复 workflow 前须清）。
6. **TLS 参考反代**：`deployments/reverse-proxy/`（Caddy + nginx + 华文 README，`/metrics` 刻意不出公网，上线前检查清单含 production 总开关警示）。

## 实施与评审轨迹

- codex 按 03-design 函数级 spec 实施；Claude 逐行 review 修正 3 处（zip ErrFormat 误标超限 → 三态语义、Caddy/nginx 示例暴露 `/metrics`、补 INTERNAL_TOKEN 同类弱默认）；opus subagent 独立安全二审（结论：无高危绕过；1 中危文档缺口 + 2 低危加固，全部已修，接受项记录在 04）。

## 部署与症状级验证终态（2026-07-05 实测回填）

- 主栈重建部署 server + 全部 worker（含 joern/soot/ts/polyglot/generation，zip 加固覆盖每个分析容器），全部 Started/Healthy；
- `/health` 200；启动日志无「临时 secret」告警 = `.env` 强 secret 透传生效；
- CORS 三用例 curl 实测：`http://localhost:3000` 与 `http://192.168.67.3:3000` 均返回正确 `Access-Control-Allow-Origin`，`http://evil.example` 仅 `Vary: Origin` 无跨域头；
- 端到端登录：POST /api/v1/auth/login（带 Origin）200 + token 签发成功——新 secret 签发链路完整。

## 风险与回滚（P 级）

- 已签发 token 因 secret 换值全部失效——重新登录即可，无数据影响；
- CORS 收紧若误伤未知 origin：临时在 `.env` 扩 `CORS_ALLOWED_ORIGINS` 即可，无需改码；
- 回滚：revert 单 commit + `docker compose up -d --build server worker`；无 schema 变更。

## 遗留交接

| 项 | 去向 |
| --- | --- |
| 前端 13 个 high npm 漏洞清账 | 独立依赖升级任务（建议与 A4 的 node 18→22 基镜像升级同批） |
| worker/mcp 与 server 的校验角色拆分（B1） | A3 授权层时代 |
| secrets 进 SOPS/Vault | Phase 1 |
| prod compose override（ENVIRONMENT=production 模板化） | Phase 0 环境分离（P0-7） |
