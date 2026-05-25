# Draw V2 性能 / 三高现状评估 + 压测方案

> **新加坡中文** · 评估 Draw V2 模块在「高可用 / 高并发 / 高性能」三个维度的现状，给出压测方案 + 改进路线。
>
> 对应仓库：`code-scalpel` · `web/app/src/app/(dashboard)/draw/_v2/` + `src/app/api/draw/`
> 适用范围：本文档**只评估 Draw V2 模块**（前端 + 3 个 API 路由 + 1 个外部依赖 plantuml-server）；不评估整个 Code Scalpel 平台。

---

## 摘要（TL;DR）

| 维度 | 当前评分 | 风险 | 主要差距 |
| --- | --- | --- | --- |
| **高可用 (HA)** | ⚠️ **2/5** | 高 | 单实例部署、单点 plantuml-server、无健康检查、无故障转移 |
| **高并发 (HC)** | ⚠️ **2/5** | 中 | 无限流、无队列、in-process LRU 共享差、LLM 接口无并发控制 |
| **高性能 (HP)** | ✅ **3/5** | 中 | 客户端 WASM 渲染快、AI debounce 合理；但导出大图可能 OOM、Monaco 加载慢、PlantUML 服务端响应不可控 |

**结论**：目前 Draw V2 设计为「单实例 + 单用户体验优先」的产品形态，**不具备生产级三高能力**。但抽象设计良好，**升级路径清晰**（约 2-3 周工作量可达 4/5）。

---

## 1. 系统全景 + 性能相关组件

```
                          ┌─────────────────────────┐
                          │   浏览器（多用户多 tab）   │
                          │                          │
                          │  /draw → DrawV2Page      │
                          │   ├ Monaco editor (WASM) │
                          │   ├ Excalidraw / Draw.io │
                          │   ├ mermaid/d2/graphviz  │
                          │   │   (本地 WASM 渲染)   │
                          │   ├ IndexedDB 持久化      │
                          │   └ jsPDF / canvas 导出   │
                          └─────────────┬────────────┘
                                        │ HTTPS
                          ┌─────────────▼────────────┐
                          │   Next.js dev/prod        │
                          │   (单实例, standalone)    │
                          │                          │
                          │  /api/draw/chat   ─┐     │  ai-sdk SSE 流式
                          │  /api/draw/render ─┤     │  fetch proxy
                          │  /api/draw/mcp    ─┘     │  generateText 单次
                          └─────────────┬────────────┘
                                        │
                         ┌──────────────┼──────────────┐
                         ▼              ▼              ▼
              ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
              │ DeepSeek API │ │ plantuml-srv │ │ embed.diagrams.net │
              │ (外部)        │ │ :8180 (内网) │ │ (外部 iframe)      │
              │ chat-streams │ │ Java + jetty │ │ PostMessage 双向    │
              └──────────────┘ └──────────────┘ └──────────────────┘
```

性能链路上的「关键资源」：

| 资源 | 类型 | 容量 / 限制 | 备份 / 降级 |
| --- | --- | --- | --- |
| Next.js 进程 | 单实例 | 内存 = 容器 limit | ❌ 没有 |
| in-process LRU cache | 内存 Map | 50 条 / 5min TTL | 失效后直查 plantuml-server |
| DeepSeek API | 外部 SaaS | 厂商 rate limit（具体不详） | ❌ 没有 fallback 模型 |
| plantuml-server | 单容器 | Java 内存 + 单进程 | ❌ 没有 |
| embed.diagrams.net | 公共 CDN | drawio 团队保障 | ❌ 没有 self-host |
| IndexedDB | 浏览器本地 | 50MB-500MB | N/A (per-user) |

---

## 2. 三高现状深度评估

### 2.1 高可用 (HA) — 评分 **2/5**

#### 当前设计

- **Next.js 单实例**：docker-compose 起 1 个 `code-scalpel` 容器；`restart: unless-stopped` 重启
- **plantuml-server 单容器**：`restart: unless-stopped`，无 healthcheck
- **embed.diagrams.net 公共 CDN**：依赖 drawio 团队的 SLA
- **DeepSeek API**：依赖厂商 SLA + 我们的 API key 配额

#### 风险点

| 故障场景 | 影响 | 当前应对 |
| --- | --- | --- |
| Next 进程崩溃 | /draw 完全不可访问 | docker restart（30s+ 中断） |
| plantuml-server 挂 | PlantUML 渲染失败（其他 5 引擎仍可用） | 用户看到 502 错误，无自动 fallback |
| DeepSeek API down | AI Chat / MCP V2 完全失效 | 用户看到 error 不能用 AI |
| embed.diagrams.net 域名劫持 / 不可达 | Draw.io 引擎完全失效 | 用户看到 iframe 空白 |
| in-process LRU cache miss 风暴 | plantuml-server QPS 暴增 | 没有限流 |

#### 缺失能力

- ❌ Health check endpoint（K8s liveness/readiness probe 无法工作）
- ❌ Graceful shutdown（Next 收到 SIGTERM 不会等流式 SSE 完成）
- ❌ Circuit breaker（DeepSeek 持续 fail 时不会自动断开冷却）
- ❌ Multi-replica 部署（无 sticky session / shared cache）
- ❌ Fallback 链（PlantUML 挂 → 没有 backup 渲染服务）
- ❌ 监控告警（Prometheus metrics 没暴露 draw v2 自己的指标）

---

### 2.2 高并发 (HC) — 评分 **2/5**

#### 当前设计

- Next.js 默认行为：单事件循环处理所有请求，I/O bound 友好（PlantUML proxy 是 I/O bound）
- /api/draw/chat 是 streaming SSE，每个连接占用一个 fetch handler，理论上 hundreds 并发可承受
- in-process LRU 缓存避免重复渲染同 source

#### 风险点

| 场景 | 实际行为 |
| --- | --- |
| 100 用户同时点 PlantUML | Next 把 100 个 fetch 请求转给 plantuml-server，PlantUML JVM 内可能创建 100 个线程，OOM 风险 |
| 100 用户同时调 AI Chat | 100 个 SSE 连接打 DeepSeek；DeepSeek 限流可能直接 429 |
| 一个用户连续点 100 次 Export PDF | 浏览器主线程被 canvas + jsPDF 阻塞，UI 卡死 |
| 一个用户 MCP 端点高频调用 | 全部打到 DeepSeek，烧 token + 触发限流 |

#### 缺失能力

- ❌ Rate limiting（per-IP / per-user / per-tool）
- ❌ Request queue（PlantUML 渲染本应排队限并发）
- ❌ Per-user concurrency cap（一个用户最多 N 个 in-flight chat）
- ❌ LLM 调用并发控制（DeepSeek 厂商有 QPS 限制，我们没有 client-side throttle）
- ❌ 共享缓存（in-process LRU 多实例下失效率高）
- ❌ Async job queue（导出 PDF 这类长任务应异步）

---

### 2.3 高性能 (HP) — 评分 **3/5**

#### 当前数据点（基于 2026-05-17 真实 baseline）

> **已跑过一次完整 baseline 压测**（k6 / lighthouse / playwright），详细数据见 `docs/perf/reports/baseline-2026-05-17.md`。
> 早期文档里的"估计 / 肉眼观察"被本节真实数字替换。

**关键测量**：

| 指标 | 真实值 | 来源 |
| --- | --- | --- |
| /api/draw/render p95 (cache hit) | 8.3 ms | S2 k6 |
| /api/draw/render p99 (cache hit) | 13.3 ms | S2 k6 |
| /api/draw/render 100 RPS 持续 1.5 min | 0 错 | S2 k6 |
| /api/draw/chat p95 (DeepSeek SSE) | 1843 ms | S3 k6 |
| /api/draw/chat 内容合规率 (含 mermaid 关键字) | 73.6% | S3 k6 |
| Lighthouse /draw 首屏 perf 分 | 52/100 | S1 |
| Lighthouse LCP | 4124 ms | S1 |
| 20 用户并发首屏成功率 | **5/20 = 25%** | S4 playwright |
| 20 并发下 login 平均耗时 | 18.1 s | S4 |
| SVG 导出单次 | ~85 ms | S5 |
| 30 次连续导出 JSHeap 增长 | 13 MB（无泄漏） | S5 |

| 操作 | 估计耗时 | 备注 |
| --- | --- | --- |
| 冷启动 `/draw` 首屏 | 2-5s | Next dev 编译 + Monaco chunk + Excalidraw chunk lazy load |
| 切引擎（同会话内） | < 200ms | adapter 切换 + source reset |
| 首次切到 D2 | 8-12s | D2 WASM Worker 启动（Blob URL + wasm 实例化） |
| 首次切到 Graphviz | 3-5s | hpcc-js wasm 加载 ~5MB |
| Mermaid 默认渲染 | < 100ms | mermaid.render 本地 |
| PlantUML 默认渲染 | 300-500ms | 网络 + 解析 + 缓存 miss |
| PlantUML cache hit | < 50ms | 内存 LRU |
| AI generate 一张图 | 3-8s | DeepSeek streaming（取决于 source 长度） |
| 导出 PNG 中等图 | 200-500ms | SVG → Canvas → toBlob |
| 导出 PDF 中等图 | 500-1500ms | + jsPDF dynamic import + image embed |
| 模板库 dialog 打开 | < 100ms | 静态数组 + React render |
| IndexedDB autosave | < 50ms | idb 包装 |

#### 优点（HP 强）

- ✅ 客户端 WASM 渲染（mermaid / graphviz / d2）—— 无后端往返，本地秒级
- ✅ PreviewPanel 300ms debounce —— 编辑时不会每个 keystroke 都重渲染
- ✅ /api/draw/render 进程内 LRU —— 同 source 二次请求 < 50ms
- ✅ jsPDF / Monaco / Excalidraw dynamic import —— 不进入主 bundle
- ✅ next build 标准化 chunk split —— 6 引擎按需 lazy
- ✅ IndexedDB autosave 1s debounce —— 不卡 UI

#### 缺点（HP 弱）

- ❌ **大 SVG 导出 OOM**：3000×3000@2x 的 PNG 约 36MB，Canvas 内存峰值更高，老旧设备崩溃
- ❌ **Monaco 加载慢**：首屏 2-3MB chunk，弱网用户体感卡
- ❌ **PlantUML 网络往返不可控**：plantuml-server 单实例，并发上去后排队
- ❌ **D2 首启慢**：12s 启动 Worker + WASM 是用户能感知的卡顿
- ❌ **AI Chat 流式长 prompt 慢**：source 很长时（>3000 字符）modify 模板编 prompt ~30KB，DeepSeek 首 token 延迟 1-2s
- ❌ **Export PDF 阻塞 UI**：导出过程在主线程跑 canvas + jsPDF
- ❌ **Excalidraw 大场景拖动卡顿**：> 200 elements 时 onChange 频率高，serialize 累积消耗

---

## 3. 压测方案（即可实施）

### 3.1 目标 + 通过线

| 指标 | 目标值 | 通过线 |
| --- | --- | --- |
| /draw 首屏 LCP | < 2.5s | < 4s |
| /draw 切引擎 | < 200ms | < 500ms |
| Mermaid 渲染 | < 200ms (p95) | < 500ms (p95) |
| PlantUML 渲染 cache miss | < 800ms (p95) | < 2s (p95) |
| PlantUML 渲染 cache hit | < 100ms (p99) | < 200ms (p99) |
| AI generate 首 token | < 2s | < 5s |
| AI generate 全完成 | < 8s | < 15s |
| 导出 PNG (中图) | < 1s | < 3s |
| 导出 PDF (中图) | < 2s | < 5s |
| /api/draw/render QPS @ 50 并发 | > 200 RPS | > 50 RPS |
| /api/draw/chat 并发连接 | > 100 | > 50 |
| 错误率 | < 0.1% | < 1% |

### 3.2 工具栈

| 层 | 工具 | 用途 |
| --- | --- | --- |
| 前端 perf | Lighthouse / WebPageTest | LCP / TBT / Speed Index |
| API 压测 | k6 (Grafana) | HTTP + SSE 模拟 |
| Browser load | playwright + autocannon | 多浏览器并发模拟真实用户 |
| 监控 | Prometheus + Grafana（已部署） | 增加 draw_v2_* metric |
| 链路追踪 | OpenTelemetry（待加） | API → plantuml → SVG return |

### 3.3 压测脚本草案

#### S1. Lighthouse 自动化（前端）

```bash
# scripts/perf/draw-v2-lighthouse.sh
npm install -g lighthouse
DEV_URL=http://localhost:3210
for engine in mermaid plantuml graphviz d2 excalidraw drawio; do
    lighthouse "${DEV_URL}/draw" \
        --chrome-flags="--headless --no-sandbox" \
        --output=json \
        --output-path="./perf-reports/draw-${engine}.json" \
        --only-categories=performance
done
node scripts/perf/aggregate-lighthouse.mjs
```

输出表格 LCP / TBT / Speed Index 6 引擎对比。

#### S2. k6 渲染路由压测（后端）

```js
// scripts/perf/k6-render.js
import http from 'k6/http'
import { check } from 'k6'

export const options = {
    scenarios: {
        ramp: {
            executor: 'ramping-arrival-rate',
            startRate: 10,
            timeUnit: '1s',
            preAllocatedVUs: 50,
            stages: [
                { duration: '30s', target: 50 },   // 30s 内爬升到 50 RPS
                { duration: '1m', target: 100 },   // 1min 内到 100 RPS
                { duration: '30s', target: 200 },  // 30s 内冲 200 RPS
            ],
        },
    },
    thresholds: {
        'http_req_duration{name:render}': ['p(95)<2000', 'p(99)<5000'],
        'http_req_failed{name:render}': ['rate<0.01'],
    },
}

const SOURCES = [
    '@startuml\nAlice -> Bob: hi\n@enduml',
    '@startuml\nactor A\nB -> A\n@enduml',
    // ... 加 10 个 unique source 测 cache miss
]

export default function () {
    const src = SOURCES[Math.floor(Math.random() * SOURCES.length)]
    const res = http.post(
        'http://localhost:3210/api/draw/render',
        JSON.stringify({ engine: 'plantuml', source: src, format: 'svg' }),
        { headers: { 'Content-Type': 'application/json' }, tags: { name: 'render' } },
    )
    check(res, {
        'status 200': (r) => r.status === 200,
        'svg returned': (r) => r.body.includes('<svg'),
        'cache header': (r) => r.headers['X-Render-Cache'] !== undefined,
    })
}
```

跑：`k6 run scripts/perf/k6-render.js`

#### S3. k6 AI Chat SSE 压测（流式）

```js
// scripts/perf/k6-chat.js
import http from 'k6/http'
export const options = {
    vus: 20,
    duration: '2m',
}
const INTENTS = ['流程图三步', 'ER 用户订单商品', '类图 Animal Dog Cat']
export default function () {
    const intent = INTENTS[Math.floor(Math.random() * INTENTS.length)]
    const res = http.post(
        'http://localhost:3210/api/draw/chat',
        JSON.stringify({ engine: 'mermaid', currentSource: '', userMessage: intent }),
        {
            headers: { 'Content-Type': 'application/json' },
            timeout: '30s',
        },
    )
    // SSE: 收完 body 才返；body 是 SSE chunks 拼接，包含 mermaid 关键字
    check(res, {
        'status 200': (r) => r.status === 200,
        'has mermaid': (r) => /flowchart|graph|TD|LR/.test(r.body),
        'time < 15s': (r) => r.timings.duration < 15000,
    })
}
```

#### S4. playwright 真实浏览器并发

```js
// scripts/perf/playwright-multi-user.mjs
import { chromium } from 'playwright'
const N_USERS = 50
const browsers = await Promise.all(Array.from({ length: N_USERS }, () => chromium.launch()))

async function userSession(browser, idx) {
    const page = await browser.newPage()
    await page.goto('http://localhost:3210/login')
    // login...
    await page.goto('http://localhost:3210/draw')
    // 模拟用户操作：切引擎 → 改 source → 等渲染
    const t0 = Date.now()
    await page.click('button:has-text("PlantUML")')
    await page.waitForSelector('svg[data-diagram-type]', { timeout: 15000 })
    console.log(`User ${idx}: PlantUML render took ${Date.now() - t0}ms`)
}

await Promise.all(browsers.map((b, i) => userSession(b, i)))
```

#### S5. 导出压力（前端 CPU）

```js
// scripts/perf/export-stress.mjs
// 单浏览器 tab，连续点 PDF 100 次，监测内存
const measurements = []
for (let i = 0; i < 100; i++) {
    const t0 = performance.now()
    await page.click('button:has-text("PDF")')
    await page.waitForEvent('download')
    measurements.push(performance.now() - t0)
    if (i % 10 === 0) {
        const mem = await page.evaluate(() => performance.memory?.usedJSHeapSize || 0)
        console.log(`iter=${i} avg=${avg(measurements.slice(-10))}ms mem=${mem/1024/1024}MB`)
    }
}
```

### 3.4 压测自动化 + 报告

- 把 S1-S5 接到 CI：每周 nightly 自动跑，生成 `perf-report-YYYY-MM-DD.html`
- 历史趋势曲线：Grafana panel 显示 LCP / p95 / RPS 时间轴
- 回归检测：每次 PR 跑 quick smoke（5 分钟），通过线降 1 级（如 PlantUML p95 < 4s 而非 < 2s）；nightly 跑完整 30 分钟
- 告警：通过线降级 / 错误率 > 1% / RPS 不达预期 → Slack 通知

---

## 4. 改进路线（按 ROI 排序）

### 4.1 优先级 P0（必须做，1-2 天）

#### P0.1 健康检查 + 监控指标

```ts
// src/app/api/draw/health/route.ts
export async function GET() {
    const checks = await Promise.allSettled([
        fetch(`${PLANTUML_BASE}/svg`, { method: 'POST', body: '@startuml\nA->B:test\n@enduml', signal: AbortSignal.timeout(2000) }),
        fetch(process.env.DRAW_AI_BASE_URL + '/v1/models', { headers: { Authorization: `Bearer ${process.env.DRAW_AI_API_KEY}` }, signal: AbortSignal.timeout(2000) }),
    ])
    return Response.json({
        status: 'ok',
        deps: {
            plantuml: checks[0].status === 'fulfilled' ? 'up' : 'down',
            llm: checks[1].status === 'fulfilled' ? 'up' : 'down',
        },
    })
}
```

K8s probe 直接走这个；Grafana 拉这个做告警。

#### P0.2 LRU cache 命中率指标

```ts
// 在 /api/draw/render 加 metrics
let cacheHits = 0
let cacheMisses = 0
// 暴露 /api/metrics 给 Prometheus 拉
```

#### P0.3 限流（per-IP basic）

用 `@upstash/ratelimit` 或自写：
- /api/draw/render：100 req/min per IP
- /api/draw/chat：10 req/min per IP（LLM 贵）
- /api/draw/mcp：50 req/min per IP

---

### 4.2 优先级 P1（应该做，3-5 天）

#### P1.1 PlantUML 多实例 + 负载均衡

docker-compose 改 plantuml-server replicas: 3 + nginx round-robin。/api/draw/render 走 nginx vhost。可承载 3 倍 QPS。

#### P1.2 Redis cache（共享 LRU）

把 in-process LRU 换为 Redis：

```ts
interface RenderCache {
    get(key: string): Promise<string | null>
    set(key: string, svg: string, ttlSec: number): Promise<void>
}
```

两个实现：`InProcessCache`、`RedisCache`。env 切换。多实例下命中率达单实例水平。

#### P1.3 AI 调用 circuit breaker

DeepSeek 连续 fail 5 次 → 10 秒冷却期内直接拒绝并提示用户"AI 服务恢复中"。避免雪崩。

#### P1.4 客户端 export 后台化

PDF 导出走 Web Worker，主线程不卡。

```js
// _v2/workers/export.worker.ts
self.onmessage = async (e) => {
    const { svgText, format } = e.data
    // SVG → PNG (OffscreenCanvas) → PDF (jsPDF) → postMessage(blob)
}
```

OffscreenCanvas 在 Worker 里跑 canvas 不阻塞主线程。

---

### 4.3 优先级 P2（值得做，1 周+）

#### P2.1 LLM 多模型 fallback chain

```
DeepSeek (主) → Claude (备) → 本地 Ollama (最终兜底)
```

`getModel()` 升级为 `getModelChain()` + 失败重试逐级降级。

#### P2.2 Self-host drawio

把 embed.diagrams.net 的 `webapp/` 部署到我们 `/drawio/` 路径下。DrawIoCanvas iframe src 切到本地。消除外部依赖。

#### P2.3 SSR cluster

Next.js standalone 在 docker-compose 起 3-5 replicas，sticky session 不需要（无 server-side state），nginx upstream 即可。LLM SSE 长连接走 sticky 或 SSE-aware proxy（Caddy / HAProxy）。

#### P2.4 PlantUML 异步队列

长任务（如 PlantUML 复杂图 > 5s）走异步：
- POST 接受请求 → 返 task_id
- GET /api/draw/render/:taskId 轮询或 SSE 通知
- 队列用 BullMQ + Redis

避免阻塞 HTTP 连接。

#### P2.5 OpenTelemetry 链路追踪

```
HTTP request → Next handler → fetch plantuml → fetch DeepSeek
       ↓ trace_id 串起来
       Jaeger / Tempo 可视化
```

定位慢请求根因。

---

### 4.4 长期路线 P3+

- Browser-side LLM（WebGPU + 小模型）做实时 prompt 补全，减少 API 调用
- Edge runtime 部署（Vercel Edge / Cloudflare Workers）做地理就近
- A/B test framework 评估 prompt 改动对 LLM 输出质量的影响
- 用户行为分析 + 自适应预热（如发现用户常用 D2 → 提前 prefetch D2 WASM）

---

## 5. 立即可执行的 Day-1 行动

1. **写并跑一次 §3.3 的 S1 Lighthouse 脚本**，建立 baseline 数据。落到 `docs/perf/reports/baseline-YYYY-MM-DD.html`。
2. **写并跑 §3.3 S2 k6 render 压测**，看 PlantUML 在多大 QPS 下崩。记录拐点。
3. **加 §4.1 P0.1 health check**，给运维一个标准接入点。
4. **加 §4.1 P0.3 限流**，至少防恶意 / bug 循环调爆 LLM 配额。
5. **建 Grafana panel**：3-4 个 panel 显示 draw_v2 的 RPS / p95 / 错误率 / cache 命中率。

预计 1-2 天可全部上线。完成后三高现状评分预计：

| 维度 | 当前 | Day-1 后 |
| --- | --- | --- |
| HA | 2/5 | 3/5 |
| HC | 2/5 | 3/5 |
| HP | 3/5 | 3/5（无变化，需 P1.1 P1.4） |

---

## 6. 评估方法 + 结论

### 评分依据

每个维度 5 分制：

| 分 | 含义 |
| --- | --- |
| 5 | 生产级 SLA 99.9%+；自动化处理常见故障 |
| 4 | 多实例 / 健康检查 / 限流齐全；可处理 90% 故障场景 |
| 3 | 单实例 + 基本监控；故障需人工介入 |
| 2 | 单实例无监控 ⬅ **当前** |
| 1 | 无任何 production-ready 设计 |

### 总结论

> Draw V2 当前是「**产品功能完整、生产能力薄弱**」的状态。
>
> 这个状态符合 Phase 0-5 的设定目标：**先把 6 引擎 / source-centric / AI 集成 / 持久化等核心范式跑通，验证抽象设计的可行性**。三高能力没投入是有意识的 trade-off（5 个 Phase 周期内塞不下）。
>
> 升级路径很清晰：
> - **2 天**：基础监控 + 限流 + health check（Day-1 行动 §5）
> - **1 周**：Redis cache + 多实例 PlantUML + Export Worker + Circuit breaker（§4.2）
> - **2-3 周**：LLM fallback + self-host drawio + SSR cluster + 异步队列（§4.3）
>
> 抽象设计的好处是改造主要在 **API 层和部署层**，前端 / adapter / source-centric 范式都不动。Phase 6+ 阶段做完上述路线，三高达 4/5 是合理目标。

---

**文档版本**：v1.0 · 2026-05-17 · 对应 commit `b6e7181`（main merge）
**评估人**：基于 5 个 Phase 实施过程中的观察 + 代码静态分析；**未做正式压测**（待 §3 落地）
