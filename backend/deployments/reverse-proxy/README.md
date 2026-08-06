# 生产 TLS 反代参考

本目录提供生产环境的 TLS 终结参考配置，不会被默认 `docker compose` 自动加载。应用内的 API、前端与 Hocuspocus sidecar 继续监听明文端口，生产流量应先进入 Caddy 或 nginx，再由反代转发到内网端口。

## 为什么不在应用内做 TLS

- TLS 证书续签、OCSP、HSTS、HTTP 到 HTTPS 跳转属于边缘入口职责，放在 Caddy/nginx 更容易统一治理。
- API server、前端 server 与 Hocuspocus 可以保持简单的内网 HTTP/WS 拓扑，减少每个进程各自管理证书的复杂度。
- 后续接入负载均衡或云厂商证书管理时，只需要替换入口层，不需要改应用代码。

## 示例拓扑

| 公网域名 | 反代目标 | 用途 |
| --- | --- | --- |
| `https://code-scalpel.example.com` | `127.0.0.1:3000` | 前端页面 |
| `https://code-scalpel.example.com/api/*` | `127.0.0.1:8080` | API |
| `https://code-scalpel.example.com/health` | `127.0.0.1:8080` | 健康检查 |
| `wss://collab.code-scalpel.example.com` | `127.0.0.1:1234` | Hocuspocus WebSocket |

## CORS 与前端配置

生产环境必须把浏览器实际访问的 HTTPS origin 写入后端白名单：

```env
CORS_ALLOWED_ORIGINS=https://code-scalpel.example.com
```

如果启用协作编辑，浏览器拿到的 WebSocket 地址也要改为公网 TLS 地址：

```env
COLLAB_PUBLIC_ENDPOINT=wss://collab.code-scalpel.example.com
```

不要在生产设置 `CORS_ALLOWED_ORIGINS=*`。后端安全校验会拒绝这种配置。

## 使用 Caddy

1. 复制 `Caddyfile.example` 为实际 Caddy 配置。
2. 替换 `code-scalpel.example.com`、`collab.code-scalpel.example.com` 与 `email`。
3. 确认 Caddy 机器能访问 `127.0.0.1:8080`、`127.0.0.1:3000`、`127.0.0.1:1234`，或按实际内网地址调整 upstream。
4. 确保 80/443 可被公网访问，Caddy 会自动申请和续签 ACME 证书。

## 使用 nginx

1. 复制 `nginx.conf.example` 到实际 nginx 配置路径。
2. 替换两个 `server_name` 与证书文件路径。
3. 使用 certbot、acme.sh 或云证书服务准备 `fullchain.pem` 与 `privkey.pem`。
4. reload 前先运行 `nginx -t` 检查配置。

## 上线前检查

- **`ENVIRONMENT=production` 必须显式设置**——这是全部生产硬门的总开关。默认 compose 硬编码 `ENVIRONMENT=development`（面向单机开发），该状态下 JWT 必填/长度校验、CORS 拒通配等严格校验**全部休眠**：JWT 留空会静默生成随机临时 secret（重启即失效）、CORS 配 `*` 也不会被拒。生产部署必须用 compose override 或部署模板把它覆盖为 `production`，否则以下各项检查形同虚设。
- `JWT_SECRET` 至少 32 字节，且不是仓库内出现过的弱默认字面量。
- 如启用协作编辑，`HOCUSPOCUS_JWT_SECRET` 与 `INTERNAL_TOKEN` 至少 32 字节，且与 sidecar 环境变量一致。
- `CORS_ALLOWED_ORIGINS` 只包含真实 HTTPS origin。
- 反代入口已启用 HTTPS，浏览器访问 API 与 WebSocket 都不再走明文。
- `/metrics` 不经公网反代暴露（示例配置已刻意排除，Prometheus 走内网直抓）。
- 注意 `ENVIRONMENT=test` 是隔离测试栈专用旁路（跳过全部严格门），生产模板绝不可落到该值。
