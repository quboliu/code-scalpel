/**
 * S3: /api/draw/chat SSE 流式 LLM 压测
 *
 * 限制：单连接持有时间长（3-15s），不像 render 那样快进快出。
 * 模式：恒定 VU 数，每个 VU 完成一次就开始下一次。
 *
 * 跑法：~/bin/k6 run -e BASE_URL=http://localhost:3210 scripts/perf/k6-chat.js
 */
import http from 'k6/http'
import { check } from 'k6'

const BASE = __ENV.BASE_URL || 'http://localhost:3210'

export const options = {
    vus: 10,             // 10 个并发用户
    duration: '60s',     // 跑 1 分钟
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
    thresholds: {
        'http_req_duration{name:chat}': ['p(95)<15000'],
        'http_req_failed{name:chat}': ['rate<0.05'],
    },
}

const INTENTS = [
    '流程图三步：登录→验证→主页',
    '类图：Animal 父类，Dog Cat 子类',
    '时序图：用户→前端→后端→数据库',
    '状态机：待支付→已支付→已发货',
    'ER 图：User 和 Order 一对多',
]

export default function () {
    const intent = INTENTS[Math.floor(Math.random() * INTENTS.length)]
    const res = http.post(
        `${BASE}/api/draw/chat`,
        JSON.stringify({ engine: 'mermaid', currentSource: '', userMessage: intent }),
        {
            headers: { 'Content-Type': 'application/json' },
            tags: { name: 'chat' },
            timeout: '30s',
        },
    )
    check(res, {
        'status 200': (r) => r.status === 200,
        'has mermaid keyword': (r) => /flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|TD|LR/.test(r.body || ''),
        'time < 20s': (r) => (r.timings?.duration ?? 99999) < 20000,
    })
}

export function handleSummary(data) {
    return {
        'perf-reports/k6-chat-result.json': JSON.stringify(data, null, 2),
        stdout: textSummary(data),
    }
}

function textSummary(data) {
    const m = data.metrics
    const dur = m.http_req_duration?.values || {}
    const cnt = m.http_reqs?.values?.count || 0
    const errRate = m.http_req_failed?.values?.rate || 0
    const checks = m.checks?.values || {}
    return `
==== S3 k6 chat SSE 压测结果 ====
总请求数:        ${cnt}
错误率:          ${(errRate * 100).toFixed(2)}%
请求耗时 (ms):
  avg:           ${dur.avg?.toFixed(1)}
  med:           ${dur.med?.toFixed(1)}
  p90:           ${dur['p(90)']?.toFixed(1)}
  p95:           ${dur['p(95)']?.toFixed(1)}
  p99:           ${dur['p(99)']?.toFixed(1)}
  max:           ${dur.max?.toFixed(1)}
checks 通过率:   ${((checks.passes / (checks.passes + checks.fails) || 0) * 100).toFixed(1)}%
====================================
`
}
