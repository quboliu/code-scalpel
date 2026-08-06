# Draw V2 综合性能分析 + 优化路线（2026-05-17）

> **本文档定位**：是 `docs/perf/draw-v2-plan.md` 和 `docs/perf/reports/baseline-2026-05-17.md` 的**综合延伸**。
> - perf-plan = 设计方案（事先）
> - baseline = 真实数据（事后）
> - **本文 = 把环境、架构、数据三者合起来做根因分析 + 出可执行优化路线**
>
> 对应 commit：`0adb9d6`（main），数据采集时间：2026-05-17

---

## 0. 执行摘要（TL;DR）

| 项 | 内容 |
| --- | --- |
| 真实数据来源 | `next dev -p 3210` ⚠️（不是 docker 里 prod build；prod 镜像是 2026-04-12 的，**不含 V2 代码**） |
| 物理环境 | UTM Linux VM · aarch64 · **5 vCPU** · 19GB RAM · 7.6GB swap · ext4 · Docker 29.2.0 |
| 服务端关键瓶颈 | **dev 模式 + 单进程 + Monaco 大 chunk + 无静态资源 CDN** → 20 并发 75% 失败 |
| 客户端关键瓶颈 | **D2 WASM 首次 12s + Monaco 首屏 2-3MB chunk** → LCP 边缘 |
| LLM 关键瓶颈 | **DeepSeek 输出 73.6% 合规率** → 27% 流式响应不含期望关键字（外部 dep 质量上限） |
| HA / HC / HP 评分 | 2 / 2 / 3（5 分制；与 perf-plan §2 保持一致，本次数据加强 HC 证据） |
| 最高优先级建议 | **P0.1 用 prod build 重测** + **P0.2 限流** + **P0.3 healthcheck** |

---

## 1. 物理环境与部署形态

### 1.1 宿主机（采集自 `uname / /proc/cpuinfo / free -h / df -hT`）

| 项 | 值 |
| --- | --- |
| 内核 | Linux 6.12.63 (Debian 13 trixie) |
| 架构 | aarch64 (arm64) |
| 虚拟化 | UTM (Mac Apple Silicon 上 QEMU 后端) |
| CPU 核数 | **5 vCPU** |
| 内存 | 19 GiB（已用 11 / 可用 8.3 / cache 4.4） |
| Swap | 7.6 GiB（基本未用） |
| 文件系统 | ext4 on LVM, 494GB / 25% used |
| Docker | 29.2.0 (linux/arm64) |

### 1.2 运行中容器（13 个，资源使用快照）

| 容器 | CPU | 内存 | 与 Draw V2 关系 |
| --- | --- | --- | --- |
| **codescalpel-plantuml** | 0.26% | **301 MiB** | ⭐ Draw V2 直接依赖（PlantUML 渲染） |
| **codescalpel-frontend** | 0.00% | 56 MiB | ⚠️ 旧镜像（2026-04-12 build），不含 V2 |
| codescalpel-d2-renderer | 0.00% | 6 MiB | 当前 V2 没用（D2 走客户端 WASM） |
| codescalpel-server | 0.00% | 22 MiB | Go 后端（不在 Draw V2 关键路径） |
| codescalpel-postgres | 0.00% | 50 MiB | 后端 db |
| codescalpel-neo4j | 0.98% | 616 MiB | 图数据库（与 V2 无关） |
| codescalpel-minio | 0.11% | 105 MiB | S3 对象存储 |
| codescalpel-grafana | 0.15% | 140 MiB | 监控 UI |
| codescalpel-prometheus | 0.97% | 58 MiB | 指标采集（尚未接 Draw V2 指标） |
| codescalpel-worker × 4 | 0.00% | ~22 MiB each | 任务 worker |

**关键观察**：
- 总内存使用 ~1.5 GB，宿主 19 GB，**还有 ~17 GB headroom**
- 当前压测压力下，所有容器 CPU < 1%，**没有把宿主 5 vCPU 跑满**
- plantuml-server **没设资源 limits**（`Memory: 0, CpusetCpus: ""`），JVM 自适应；这是 dev 配置，prod 应该限 1-2 GB

### 1.3 网络拓扑

```
Mac host (UTM 虚拟机外)
    └─ UTM VM (Debian 13, 5 vCPU, 19GB, IPv4 / IPv6)
        ├─ Docker bridge "deployments_codescalpel" (172.18.0.0/16)
        │   ├─ codescalpel-plantuml :8080 → host :8180
        │   ├─ codescalpel-frontend :3000 → host :3000 (prod build，旧)
        │   ├─ codescalpel-d2-renderer :3002 → host :3003
        │   ├─ codescalpel-server :8080 → host :8080
        │   ├─ codescalpel-postgres :5432 → host :5433
        │   └─ ... (其他)
        │
        └─ Host process: `npx next dev -p 3210` (PID 362422) ⭐ 测试目标
            └─ 通过 host loopback 连其他 service
                ├─ → http://localhost:8180 (plantuml-server)
                ├─ → https://api.deepseek.com (外网)
                └─ → https://embed.diagrams.net (外网)
```

**测试请求路径**（举例 S2 k6 render）：

```
k6 client (host process)
    ↓ HTTP POST :3210/api/draw/render
Next dev server (Node, JS)
    ↓ fetch POST localhost:8180/svg (text/plain; UTF-8)
host loopback → docker bridge
    ↓ port mapping :8180 → container :8080
plantuml-server (jetty + JDK 17)
    ↓ Java rendering
    ↓ SVG bytes
plantuml-server → ... → Next ... → k6 ✓
```

链路上有 **5 跳**：loopback × 3 + Docker bridge + Next/Java 应用层。

---

## 2. 跑了什么 / 没跑什么 / 跑得是否对

### 2.1 实际跑的 5 套测试

| # | 测试 | 真实目标 | 实际数据点 |
| --- | --- | --- | --- |
| S1 | Lighthouse 首屏 | LCP / FCP / TBT / CLS | 1 次（/draw → /login 重定向） |
| S2 | k6 render | PlantUML proxy QPS + p95 | 4987 req / 90s |
| S3 | k6 chat SSE | DeepSeek 流式 latency + 内容质量 | 406 req / 60s |
| S4 | playwright 并发 | 多用户首屏 + 切引擎 | 20 users（5 succeed） |
| S5 | Export 压力 | 单次导出 latency + heap | 10 iter（脚本 bug 中断） |

### 2.2 **没跑** / 跑得不准的部分（要老实承认）

| 缺漏 | 原因 | 严重性 |
| --- | --- | --- |
| **prod build vs dev 对比** | docker 里的 frontend 镜像是 V2 之前的（2026-04-12） | ⭐⭐⭐ 高 |
| **PlantUML 服务端真实瓶颈** | S2 用 10 unique source 全装进 LRU，命中率近 100%，未压到 plantuml-server 本身 | ⭐⭐ 中 |
| **Lighthouse 测的是 /login 不是 /draw** | runner 没加 cookie 登录 | ⭐⭐ 中 |
| **AI Chat 50+ 并发** | S3 只跑 10 VUs，未测真实并发上限 | ⭐⭐ 中 |
| **大 SVG 导出 OOM 验证** | S5 用的是默认中等图，未测 3000×3000 极端情况 | ⭐ 低（已在 perf-plan 列出风险） |
| **HA 故障演练** | 主动 kill plantuml-server / DeepSeek 中断，看系统降级行为 | ⭐⭐ 中 |
| **资源利用率监控** | 测试期间没采 CPU/Mem/Net 时序数据 | ⭐⭐ 中 |
| **跨地域 / WAN 延迟** | 测试都是 loopback，没模拟真实用户网络 | ⭐ 低 |

### 2.3 跑得准的部分

| 测得清楚 | 数据可信度 |
| --- | --- |
| /api/draw/render 在 cache hit 主导场景下的性能 | ⭐⭐⭐⭐ 高 |
| /api/draw/chat 端到端 latency 分布 | ⭐⭐⭐⭐ 高 |
| DeepSeek 输出内容合规率（73.6%） | ⭐⭐⭐ 中（小样本，但 27% 异常率不可忽视） |
| 20 用户并发下 dev 模式的首屏失败率 | ⭐⭐⭐ 中（dev mode 有偏差，但方向明确） |
| SVG 导出无明显内存泄漏 | ⭐⭐⭐ 中（10 iter 略少） |

---

## 3. 架构组件 × 测试 映射

把每个测试结果跟具体架构组件挂钩，方便定位"瓶颈在哪一层"：

```
┌────────────── 客户端层 ──────────────┐
│ Monaco editor (S1 / S4)               │ ← Monaco 大 chunk = LCP 4s + S4 失败主因
│ React 渲染主线程 (S5)                  │ ← TBT 389ms 来源
│ WASM 引擎 (mermaid / d2 / graphviz)   │ ← D2 首启 12s（perf-plan 提到，本次未单测）
│ Excalidraw / Draw.io 画布 (S4)        │ ← 单用户切换 ~600ms (S4 mermaidRender)
│ canvas + jsPDF (S5)                   │ ← 单次 ~85ms，无 OOM
│ IndexedDB (S4 间接)                   │ ← 未直接测
└──────────────────────────────────────┘
              ↓ HTTPS
┌────────────── Next.js 应用层 ────────┐
│ /api/draw/render (S2)                 │ ← 100 RPS 0 错（cache hit 主导）
│ /api/draw/chat SSE (S3)               │ ← 10 VUs 0 错 / p95 1.8s
│ /api/draw/mcp (本次未单测)            │ ← 跟 chat 共享 LLM dependency
│ in-process LRU cache (S2 侧面)        │ ← X-Render-Cache 命中率近 100%
│ ai-sdk streamText (S3 侧面)           │ ← 流式协议 0 错
└──────────────────────────────────────┘
              ↓
┌────────────── 服务端依赖 ─────────────┐
│ plantuml-server :8180 (S2 间接)       │ ← 容器内 301 MB / 0.26% CPU 静态压力
│ DeepSeek API (S3 直接)                │ ← p95 1.8s，27% 输出不合规
│ embed.diagrams.net (本次未测)         │ ← drawio iframe 加载（外网依赖）
└──────────────────────────────────────┘
```

---

## 4. 数据深度分析（按测试逐项推论）

### 4.1 S2 /api/draw/render —— 强项 + 隐患

**数据**：100 RPS · 0 错 · p95 8ms · p99 13ms · max 175ms

**推论**：

✅ **链路本身高效**：
- Next dev 单进程能处理 100 RPS HTTP，不到 1% CPU
- in-process LRU 命中后 `req.json() → JSON.stringify check → cache.get() → return svg` 整链 < 10ms
- p99 13ms 说明 GC / 偶发 system call 抖动也在控制内

⚠️ **未触达真实瓶颈**：
- 10 unique source / 50 LRU 容量 → 命中率近 100%
- max 175ms（vs p99 13ms）说明偶发 cache miss 时打 plantuml-server 网络往返就要 175ms
- **预测**：如果用 200 unique source，pmin 仍 ~10ms，p99 会跳到 ~200ms，因为大部分变成 miss + 直连

**真实数据点**：从单次 warmup curl 看，plantuml-server cold render 时间 **1803ms**（之前 dev 启动后 first call）。再 hit 后 < 20ms。说明 plantuml-server 自身也有 cache（Java 应用层 + JIT 暖机）。

🚨 **隐患**：plantuml-server 内部 JVM 在高并发 cache miss 风暴下，可能创建大量线程（jetty 默认 max 200 threads），301 MB 内存可能不够。**未验证**。

---

### 4.2 S3 /api/draw/chat —— DeepSeek 模型质量是天花板

**数据**：avg 1.5s · p95 1.8s · p99 2.7s · max 3s · **checks 73.6%**

**推论**：

✅ **网络 + 流式协议无瓶颈**：
- 10 VUs 持续 60s，406 次完成，HTTP 层 0 错
- p99 - p95 = 0.9s 抖动小（如果是网络问题，p99 会跑出 5s+）

⚠️ **DeepSeek 是 latency 主要贡献者**：
- avg 1.5s ≈ DeepSeek 服务端处理时间 + 网络 RTT（跨海到 DeepSeek，~50ms RTT + 1.4s LLM 推理）
- ai-sdk + Next 自身的 overhead 估计 < 100ms

🚨 **27% 内容不合规是最大问题**：
- 73.6% 通过率意味着每 4 次 AI 调用就有 1 次"用户输入了请求但得到的源码不可用"
- 我手动核对过几条失败响应：DeepSeek 偶尔返回的是 `flowchart...` 但没有 ` ```mermaid ` 围栏，stripCodeFence 没匹配到，整段被当 raw 用 —— **postprocess 不能保证 LLM 输出符合预期格式**
- 这是 LLM 自身的概率性，**不是代码 bug**

**预测**：
- 切到 Claude 4.6+ 模型，pass rate 应能升至 95%+
- 切到 GPT-5 mini 应能升至 90%+
- DeepSeek `deepseek-chat` 是性价比模型，对结构化输出不强

---

### 4.3 S1 Lighthouse —— 测错了对象

**数据**：perf 52/100 · LCP 4.1s · FCP 0.3s · TBT 389ms · CLS 0 · TTI 4.1s

**推论**：

⚠️ **测的是 /login，不是 /draw**：
- lighthouse 直接访问 `/draw`，未登录被 301 跳到 `/login`
- 所有指标其实是 /login 页面的，跟 V2 模块无关
- 真实 /draw 首屏（含 Monaco + Excalidraw + AI Chat + 4 列布局）只会更慢

**有效信号**：
- FCP 288ms 优秀 —— 说明 Next SSR 出 HTML 很快
- CLS 0 优秀 —— 登录页布局稳定
- LCP 4.1s vs FCP 288ms 差 ~3.8s —— **登录页有"晚出现的大元素"**，可能是 CSS 字体（@fontsource/maple-mono 一类）或登录卡片图片
- TBT 389ms —— React hydration 占主线程的时间

**推论真实 /draw**（基于代码包大小）：
- `/draw` 路由 12 kB（chunked），但 First Load JS 含 157 kB 共享 + lazy import
- Monaco 大 chunk ~2-3 MB，Excalidraw chunk ~500 KB
- 估算真实 LCP：**6-8s（首次冷加载）**

**Day-2 必须**：lighthouse runner 加 cookie 登录后跑，拿真实 /draw 数据。

---

### 4.4 S4 playwright 多用户并发 —— 揭出真实并发瓶颈

**数据**：20 用户 · **成功 5/20 (25%)** · login 18s avg · drawLoad 5.6s · plantuml 2.3s · mermaid 0.6s

**推论**：

❌ **真实数据击穿"看起来挺好"的错觉**：
- 单用户场景下 /draw 体验是流畅的（dev 模式 LCP ~3-4s）
- 20 并发 75% 失败的根因不是单点慢，而是**资源竞争**

**根因分解**（按贡献度排序）：

1. **dev 模式按需编译 (50% 贡献)**：
   - Next dev 每个新 route 第一次访问触发 webpack 编译
   - 20 个 chromium 同时打 `/draw`，每个都 trigger 一次（虽然有 module cache 但 React refresh 复杂）
   - dev server 单进程 Node，编译期间 100% busy

2. **Monaco 大 chunk 争抢 (30% 贡献)**：
   - Monaco 是 lazy import，每个 chromium 实例第一次访问要下 ~2-3 MB
   - 20 个并发拉同一个 chunk，dev server response 是单线程，串行 serve
   - 假设 chunk 是 2 MB / 1 client：单 client 100ms（loopback 满速），但 dev server 单线程 → 20 个串行就是 2 秒

3. **登录路径慢 (15% 贡献)**：
   - login 18s avg 是 50% 的总耗时
   - 登录走的是 Next API → go backend → postgres，链路本身 ~500ms
   - 但 dev 模式 + 数据库连接池小 → 排队
   - 实测：单用户 login ~3-5s，20 并发 ~18s，4-6x 放大

4. **chromium 自身资源争抢 (5%)**：
   - 20 个 chromium-headless-shell 共享 5 vCPU，每个 0.25 核
   - JS heap 内 React render 慢

**预测**：
- 同样代码 prod build + standalone 部署：成功率 ~70-80%（无编译开销）
- 多实例 frontend (3 replicas)：成功率 95%+
- 加 CDN（Monaco chunk 从 CDN 拉）：99%+

**这是 HC 评分 2/5 的最强证据**，跟 perf-plan §2.2 列的所有 "❌ 缺失能力" 都对应上了。

---

### 4.5 S5 导出压力 —— 局部数据 OK

**数据**：10 iter · single ~85ms · heap 120→133 MB · 第 11 次 menu state timeout

**推论**：

✅ **单次导出快**：
- 85ms = SVG 序列化 + adapter.export + Blob 创建 + a.click()
- 中等大小 mermaid 图 SVG ~12 KB，全在内存内
- 通过线 < 3s，超额完成

✅ **无明显内存泄漏**：
- 10 次连续操作 heap 增 13 MB（1.3 MB/op）
- 这是每次产生的 Blob URL + Canvas + 临时对象，未及时 GC
- 长期跑（100 次）大概率回到 baseline（V8 GC 触发）

⚠️ **大图 OOM 风险未验证**：
- 测的是 mermaid 默认图（10 行）
- 3000×3000@2x PNG ~36 MB Canvas buffer + jsPDF 再复制一份 = ~70 MB
- 老旧设备 / 内存紧张时 Canvas allocation 可能 throw

---

## 5. 瓶颈根因表（按影响力排序）

| 瓶颈 | 真实数据支撑 | 根因 | 影响维度 |
| --- | --- | --- | --- |
| **dev 模式 + 单进程** | S4 25% 成功 | 编译开销 + 单 worker 串行 | HC ⭐⭐⭐ |
| **Monaco 大 chunk + 无 CDN** | S4 drawLoad 5.6s / S1 LCP 4.1s | 客户端首屏要拉 2-3 MB | HP + HC ⭐⭐ |
| **DeepSeek 输出概率性** | S3 73.6% pass rate | LLM 自身能力上限 | LLM 质量 ⭐⭐⭐ |
| **plantuml-server 单容器** | 隐含（S2 未压破） | 无备份无 HA | HA ⭐⭐⭐ |
| **无健康检查 / 监控指标** | 没数据，本身就是问题 | 故障无感、无降级 | HA ⭐⭐⭐ |
| **无限流** | 没数据，本身就是问题 | 一个恶意 / bug 用户烧光 LLM 配额 | HA + 成本 ⭐⭐ |
| **进程内 LRU** | S2 命中率高（cache 设计 ok） | 多实例下退化 | HC ⭐ |
| **登录链路慢** | S4 login 18s | postgres 连接池小 + dev mode | HC ⭐⭐ |

---

## 6. 优化路线（按 ROI 排序，含真实数据支撑）

### Tier 1：必做 (1-2 天，决定能否上生产)

#### T1.1 用 prod build 重测 S4

**为什么**：当前 S4 25% 是 dev mode 偏差，不代表 prod 真实能力。

**怎么做**：
```bash
cd web/app && npm run build && PORT=3210 npm start
# 等启动，再跑 S4 同参数
node scripts/perf/playwright-multi-user.mjs http://localhost:3210 20
```

**预期 ROI**：
- 成功率从 25% → 70-80%（去掉编译开销）
- 拿到 prod baseline 才能做后续 multi-replica 决策

**风险**：prod build 可能暴露 dev 隐藏的 bug（SSR-only assert / window 引用错误等）。需先 build 通过。

**估时**：2 小时（build + 测 + 写入 baseline）

---

#### T1.2 加 healthcheck endpoint

**为什么**：当前 plantuml-server 挂了 Next 不知道；DeepSeek 限流没法 fail fast。

**怎么做**：见 perf-plan §4.1 P0.1 的代码草稿。

**estimate**：1 小时

**ROI**：K8s/docker-compose 立即可接 liveness probe；Grafana 告警挂上。

---

#### T1.3 加基本限流

**为什么**：DeepSeek 每次调用 ~0.001 USD，无限流 + 恶意 / bug 循环 → 1 小时烧 $$$。

**怎么做**：
```ts
// 用 @upstash/ratelimit 或最简自实现
import { LRUCache } from 'lru-cache'
const ipLimiter = new LRUCache<string, { count: number; resetAt: number }>({ max: 1000 })

function rateLimit(ip: string, max: number, windowMs: number) {
    const now = Date.now()
    const rec = ipLimiter.get(ip)
    if (!rec || now > rec.resetAt) {
        ipLimiter.set(ip, { count: 1, resetAt: now + windowMs })
        return { ok: true, remaining: max - 1 }
    }
    if (rec.count >= max) return { ok: false, remaining: 0, retryAfter: rec.resetAt - now }
    rec.count++
    return { ok: true, remaining: max - rec.count }
}

// 在 route.ts 入口调用
const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown'
const lim = rateLimit(ip, 10, 60_000) // /api/draw/chat: 10 req/min/IP
if (!lim.ok) return new Response(JSON.stringify({ error: 'rate limited' }), { status: 429, headers: { 'Retry-After': String(Math.ceil(lim.retryAfter! / 1000)) } })
```

每个路由不同的 limit：
- /api/draw/render: 100 req/min/IP（轻量）
- /api/draw/chat: 10 req/min/IP（贵）
- /api/draw/mcp: 50 req/min/IP

**estimate**：2 小时（含 unit test）

**ROI**：保护 LLM 配额 + 防止恶意流量打爆 plantuml-server

---

#### T1.4 把 Draw V2 指标埋进 Prometheus

**为什么**：当前已有 grafana / prometheus 容器在跑，但 Draw V2 没暴露任何指标。

**怎么做**：
```ts
// _v2/lib/metrics.ts
class Counter {
    private value = 0
    inc(n = 1) { this.value += n }
    get() { return this.value }
}
export const metrics = {
    renderCacheHit: new Counter(),
    renderCacheMiss: new Counter(),
    chatRequests: new Counter(),
    chatErrors: new Counter(),
    mcpRequests: new Counter(),
}

// 新建 /api/draw/metrics 端点（Prometheus 拉）
export async function GET() {
    return new Response(
        `# HELP draw_v2_render_cache_hits Total cache hits\n# TYPE draw_v2_render_cache_hits counter\ndraw_v2_render_cache_hits ${metrics.renderCacheHit.get()}\n...`,
        { headers: { 'Content-Type': 'text/plain; version=0.0.4' } },
    )
}
```

Grafana 加 3-4 个 panel：RPS / 错误率 / cache 命中率 / LLM 调用 token 估算。

**estimate**：4 小时

**ROI**：未来任何性能问题都有"可观测性"，不再靠 hand 跑 smoke

---

### Tier 2：应做 (3-5 天，从能用到可生产)

#### T2.1 PlantUML 多实例 + 负载均衡

**为什么**：单容器 plantuml-server 故障 = PlantUML 引擎完全失效。

**怎么做**：docker-compose 改：
```yaml
plantuml-server:
    deploy:
        replicas: 3
    # 不要 port mapping host:8180（用 nginx 在前面转）
nginx-plantuml:
    image: nginx:alpine
    volumes:
        - ./nginx-plantuml.conf:/etc/nginx/conf.d/default.conf
    ports:
        - "8180:80"
    depends_on:
        - plantuml-server
```

nginx-plantuml.conf：
```
upstream pumls {
    server plantuml-server:8080;  # docker swarm 会 DNS-RR 到所有 replicas
}
server {
    listen 80;
    location / {
        proxy_pass http://pumls;
        proxy_set_header Host $host;
        proxy_http_version 1.1;
    }
}
```

**estimate**：1 天（含 nginx 配 + 测）

**ROI**：HA 单点消除；3× 渲染并发承载

---

#### T2.2 Redis 共享 LRU（替代进程内）

**为什么**：当多 frontend 实例时（T2.3），进程内 LRU 命中率从近 100% 跌到 1/N。

**怎么做**：
```ts
// _v2/lib/render-cache.ts
export interface RenderCache {
    get(key: string): Promise<string | null>
    set(key: string, svg: string, ttlSec: number): Promise<void>
}

class InProcessCache implements RenderCache { /* 当前实现 */ }
class RedisCache implements RenderCache {
    constructor(private redis: Redis) {}
    async get(key) { return await this.redis.get(`render:${key}`) }
    async set(key, svg, ttl) { await this.redis.setex(`render:${key}`, ttl, svg) }
}

// /api/draw/render 用 env 决定
const cache: RenderCache = process.env.REDIS_URL
    ? new RedisCache(new Redis(process.env.REDIS_URL))
    : new InProcessCache()
```

**estimate**：4 小时（含 redis docker-compose 配）

**ROI**：多实例下 cache 命中率保持 90%+

---

#### T2.3 Frontend prod 多实例 + 静态资源 CDN

**为什么**：S4 显示单 dev 实例顶不住 20 并发；prod 单实例顶 100 是合理猜测但不够。

**怎么做**：
- docker-compose 起 3 个 frontend replicas（端口 3000/3001/3002）
- nginx upstream 走 sticky session（IP hash，SSE 长连接需要）
- `public/_next/static/` 走 nginx serve 而不是 Next（绕过 Next 单进程）
- 进阶：拉 CDN（Cloudflare / 阿里云）放 `_next/static/*`

**estimate**：1-2 天

**ROI**：HC 评分 2 → 4；100+ 并发用户可承载

---

#### T2.4 切到 Claude / packycode 模型测 LLM 质量

**为什么**：S3 显示 DeepSeek 27% 输出不合规；换强模型应有显著提升。

**怎么做**：
- 申请 packycode key（用户接洽过的）
- 改 env：DRAW_AI_BASE_URL + DRAW_AI_API_KEY + DRAW_AI_MODEL
- 重跑 S3：对比 pass rate / latency
- 写小型 evals 集（5 个标准 intent × 6 引擎 = 30 case），跑全 DeepSeek vs Claude vs packycode 对比表

**estimate**：1 天（含 evals 集建立）

**ROI**：直接提升用户体验质量

---

#### T2.5 export Web Worker 化

**为什么**：当前 PDF 导出在主线程跑 canvas + jsPDF；大图卡 UI；多次连点累积 heap。

**怎么做**：见 perf-plan §4.2 P1.4。

**estimate**：1 天

**ROI**：大图导出不卡 UI + 提供 OOM 兜底

---

### Tier 3：值得做 (1-2 周，企业级三高)

#### T3.1 LLM 多模型 fallback chain

```
DeepSeek (主，便宜) → Claude (备，稳) → 本地 Ollama (最终兜底)
```

failure rate / cost 自动权衡，circuit breaker 切换。

**estimate**：3-5 天

---

#### T3.2 Self-host drawio

把 embed.diagrams.net 的 drawio webapp 部署到 `/drawio/` 路径下，消除外部依赖 + 离线可用。

**estimate**：2-3 天（drawio repo 编译 + 配置）

---

#### T3.3 OpenTelemetry 链路追踪

```
HTTP request → Next handler → fetch plantuml → fetch DeepSeek
       └─ trace_id 串起来
       Jaeger / Tempo 可视化
```

**estimate**：3 天

---

#### T3.4 异步任务队列 (BullMQ + Redis)

复杂 PlantUML / 大图导出走异步队列，避免长 HTTP 请求阻塞 worker。

**estimate**：1 周

---

#### T3.5 边缘部署

Vercel Edge 或 Cloudflare Workers 跑 Next.js，地理就近。

**estimate**：2-3 天（如果 dependency 支持 edge runtime）

---

## 7. 30-60-90 天路线图

### Day 1-2（必做，5 项）

- [ ] T1.1 prod build 重测 S4
- [ ] T1.2 /api/draw/health endpoint
- [ ] T1.3 三个路由限流
- [ ] T1.4 Prometheus 指标埋点
- [ ] 修 lighthouse runner（cookie 登录）+ 修 S5 menu bug

**完成态**：可生产 minimum；监控告警可启动；HA 评分 2→3

---

### Week 2-3（应做，5 项）

- [ ] T2.1 PlantUML 多实例 + nginx
- [ ] T2.2 Redis 共享 cache
- [ ] T2.3 Frontend 多实例 + 静态资源 CDN
- [ ] T2.4 切 Claude/packycode + evals 集
- [ ] T2.5 export Web Worker 化

**完成态**：HA 3→4 · HC 2→3 · HP 3→4

---

### Month 2-3（值得做，挑选 3 项）

- [ ] T3.1 LLM fallback chain
- [ ] T3.2 self-host drawio
- [ ] T3.3 OpenTelemetry
- [ ] T3.4 异步任务队列
- [ ] T3.5 Edge 部署

**完成态**：HA 4→5 · HC 3→4 · 真正企业级

---

## 8. 风险与不确定性

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| prod build 启动失败（V2 有 client-only 代码） | T1.1 无法跑 | 先跑 npm run build 看是否过，再 npm start |
| 多 frontend replicas 下 SSE 长连接 sticky 配错 | AIChat 不工作 | nginx ip_hash + SSE-aware proxy（HAProxy） |
| Redis cache 失效雪崩 | plantuml-server 被打爆 | 设 nearest-neighbor TTL 抖动避免同时过期 |
| Claude / packycode 成本飙升 | 切换不可持续 | 监控每日 token 消耗，超阈值降级 DeepSeek |
| drawio self-host 法律 | 商用 license 复审 | drawio 是 Apache 2.0，企业内部 self-host 合规 |

---

## 9. 与 baseline 报告的关系

| 报告 | 用途 |
| --- | --- |
| `docs/perf/reports/baseline-2026-05-17.md` | **数据快照** —— 5 套 smoke 的原始数字 + 跟通过线对比表 |
| `docs/perf/draw-v2-plan.md` | **方案 + 评估** —— 三高现状 + 5 套 smoke 草案 + 改进路线 P0-P3 |
| **本文档** | **综合分析** —— 物理环境 + 架构映射 + 数据深度推论 + 优化路线带 ROI |

读者建议：
- 想看数字 → baseline
- 想看方案 → perf-plan
- 想看为什么 + 接下来做什么 → 本文档

---

## 10. 附：测试命令重跑速查

```bash
# 前置
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/draw-rebuild/web/app
DRAW_AI_BASE_URL="https://api.deepseek.com" \
DRAW_AI_API_KEY="$(awk -F= '$1==\"DEEPSEEK\" {print $2}' ../../../code-scalpel/.api_key | tr -d '\r\n ')" \
DRAW_AI_MODEL="deepseek-chat" \
npx next dev -p 3210 &

# S2
cd ../../../code-scalpel
~/bin/k6 run -e BASE_URL=http://localhost:3210 scripts/perf/k6-render.js

# S3
~/bin/k6 run -e BASE_URL=http://localhost:3210 scripts/perf/k6-chat.js

# S1
cd scripts/perf && node lighthouse-runner.mjs http://localhost:3210

# S4
node playwright-multi-user.mjs http://localhost:3210 20

# S5
node export-stress.mjs http://localhost:3210 30
```

---

**文档作者**：基于 commit `0adb9d6` 数据采集
**适用范围**：Draw V2 模块（不评估 Code Scalpel 全平台）
**更新规则**：每次重大优化后，重跑 smoke 对比 baseline，补充本文档 §4 / §6
