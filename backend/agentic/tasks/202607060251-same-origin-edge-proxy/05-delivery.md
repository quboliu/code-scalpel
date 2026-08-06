# 交付：同源边缘反代（消灭浏览器侧 per-host 硬编码 + 免 CORS）

- task-id：202607060251-same-origin-edge-proxy
- 级别：P（改动浏览器→后端通路 + CORS 姿态 + 部署脚本）
- 状态：已闭环（Phase 1 API 同源 + Phase 2 协同 WS 同源，均症状级验证通过）
- 说明：本文为合并式交付文档，折叠了需求 / 现状 / 设计 / 变更点 / 验证 / 风险 / 回滚 / 灰度 / 监控。

## 一、需求与背景

测试账户从宿主（Mac）经 VM IP `192.168.67.3:3000` 访问前端时登录失败（"Unable to sign in"）。取证定位：后端 login 直连正常（200）、demo 用户在库、CORS 白名单含两 origin——问题在**浏览器→后端**：前端 `__cs-config.js` 的 `apiUrl=http://localhost:8080` 只在「浏览器与后端同机」时有效；远程访问时浏览器的 `localhost:8080` 指向宿主自身而非 VM，连不上后端。

一次性权宜（把 `CS_API_URL` 设成 VM IP）被用户正确质疑为「还是硬编码，不是标准解」。经确认，走**①同源反向代理**这一工业标准根本解。

**根因（共性）**：前端是浏览器侧 SPA，`apiUrl` / `hocuspocusUrl` 都是「浏览器需可达的绝对地址」，没有任何单一静态 IP 普适正确——per-host 硬编码是病灶本身。

## 二、现状（证据级，重构前）

- 浏览器→后端三套栈：A 直连（`resolveApiBase()`→runtime apiUrl，localStorage Bearer，占绝大多数）；B 同源 Next 代理 `/api/cs/*`（cs_token cookie）；C 渲染代理 `/api/draw/render`（PlantUML，无关后端）。
- 难点：① 协同 WebSocket（Hocuspocus 独立 :1234，`hocuspocusUrl` 默认 `ws://localhost:1234`，同款 localhost 坑；Next Route Handler 无法代理 WS Upgrade）；② 100MB 文件上传（multipart 直传后端，Next 代理 `req.text()` 会爆内存）；③ GET SSE（agent/cody 流，现有代理 GET 分支缓冲会吞流）。
- 利好：全站零 EventSource（SSE 皆 `fetch+getReader`，能带 header）；MinIO 当前无需浏览器可达（上传走后端中转、预签名端点休眠、下载/缩略图全后端 `io.Copy` 中转）——同源代理不必为 MinIO 开路。
- 仓库已有 `deployments/reverse-proxy/{nginx.conf,Caddyfile}.example`，但存在 `/api/*` 误吞前端 `/api/cs`、`/api/draw` 的坑，nginx 还漏 `client_max_body_size`。

## 三、设计与选型

**结论：L7 边缘反代（Caddy），不用 Next-as-proxy。** Next 当代理过不了 WebSocket、扛不住 100MB 上传，只能解决一半且留 WS 硬编码。L7 边缘把前端 + 后端 + 协同 WS 收敛到单一 origin，浏览器只认一个地址、全部相对路径路由，一举解决 apiUrl / hocuspocusUrl 两个硬编码 + CORS + WS + 大上传，且 dev 架构与生产 ingress 一致。

选型（用户拍板）：**Caddy**（默认不缓冲→SSE 直流、默认无 body 上限→100MB 免配、自动识别 Upgrade→WS 免配，dev footgun 最少）；边缘监听 **:8000**（:3000/:8080 保留直连供调试）；token 维持 localStorage Bearer（同源下够用）；范围最小化（不合并 A/B 双栈，留作后续）。

## 四、变更点

前端（code-scalpel）：
- `src/lib/api.ts::resolveApiBase()`：未配置 `apiUrl` 时返回同源相对 `/api/v1`（浏览器按页面 origin 解析）；SSR 兜底回退 `CS_BACKEND_URL`；显式 apiUrl 仍作直连 override 保留。
- `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts`：新增 `defaultHocuspocusUrl()`，未配置时按 `window.location` 派生 `ws(s)://<host>/collab`；连接点改用它。
- `docker-compose.yml`：`CS_API_URL` / `CS_HOCUSPOCUS_URL` 默认置空 → `__cs-config.js` 不注入二者 → 浏览器全同源派生。

后端 / 部署（code-scalpel）：
- 新增 `deployments/reverse-proxy/dev/Caddyfile` + `docker-compose.edge.yml`：Caddy 边缘，`/api/v1/*`+`/health`+`/ready`→后端、`/collab`(+子路径)→hocuspocus、其余→前端；经 `host.docker.internal` 够宿主已发布的 3000/8080/1234，不侵入现有栈网络。
- 修 `reverse-proxy/nginx.conf.example`：`/api/` → `/api/v1/`（放行前端 `/api/cs`、`/api/draw`）、加 `client_max_body_size 110m`、api location 加 `proxy_buffering off` / `proxy_request_buffering off`（SSE + 大上传）。
- 修 `reverse-proxy/Caddyfile.example`：`/api/*` → `/api/v1/*`。

关键路由纪律：**只路由 `/api/v1/*`，绝不用 `/api/*`**——否则 `/api/cs`、`/api/draw` 两条前端 Next Route Handler 被打到后端，Stack B 全断。

## 五、验证（症状级，真实浏览器 + 运行产物）

- 边缘路由 curl 实测：`/api/v1` login→后端 200；`/`→前端 200；`/api/cs`→401（前端 handler，非后端 404）；`/api/draw`→405（前端）；`/metrics`→404（不暴露，后端直连才 200）；`/collab` WS upgrade→101。
- Hocuspocus 路径无关性实测：直连 `/` 与 `/collab` WS upgrade 均 101；provider 源码（2.15.3）确认 `new WebSocket(this.url)` 直连 url 原样、文档名走协议内多路复用。
- 真实浏览器（puppeteer-core + 系统 chromium）经 **VM IP `192.168.67.3:8000`**（用户实际路径）：登录 POST 同源到 `:8000/api/v1/auth/login`→200、token 落 localStorage、跳 `/codesets`、鉴权态 REST 全 200（apiV1Bad=[]）、**0 console error**；dashboard 截图满血渲染 146 codeset。
- 协同 WS 同源握手（真实浏览器，localhost 与 VM IP 两路径）：按 app 相同派生开 `ws://<host>:8000/collab`→**open**；`__cs-config.js` 为 `{}`（apiUrl + hocuspocusUrl 两硬编码均消除）。
- 验证边界（诚实标注）：现有 codeset 无 space item，未驱动「多人真实协同同步/peer」全链路；已验证的是同源派生正确 + WS 握手经边缘成功 + provider 连接语义（源码）。

## 六、风险 / 回滚 / 灰度 / 监控

- 风险：① 直接访问 :3000（不经边缘）时前端 API 走相对 `/api/v1` 会 404——:3000 仅调试用，正式入口是 :8000（可临时设 `CS_API_URL` 直连 override）；② 边缘容器为新增单点，宕则整入口不可达（dev 单机可接受，生产用 ingress/HA）；③ 协同全链路 peer 同步待有 space item 时补验。
- 回滚：删边缘容器 `docker compose -f deployments/reverse-proxy/dev/docker-compose.edge.yml down`，前端 `CS_API_URL=http://<宿主可达>:8080 CS_HOCUSPOCUS_URL=ws://<宿主可达>:1234 docker compose up -d` 即回到直连（override 分支保留，代码无需回退）。
- 灰度：:3000/:8080 直连端口保留，新老入口并存；可先小流量走 :8000 再切主入口。
- 监控观察点：边缘 4xx/5xx 率、`/api/v1/*` 与 `/collab` 的 upgrade 成功率、登录 POST 200 率、上传 413（若复发说明 body 上限未生效）、SSE 首字节延迟（缓冲回归征兆）。
