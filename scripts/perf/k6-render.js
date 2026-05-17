/**
 * S2: /api/draw/render PlantUML 阶梯压测
 *
 * 跑法：~/bin/k6 run -e BASE_URL=http://localhost:3210 scripts/perf/k6-render.js
 *
 * 输出：summary 表 + perf-reports/k6-render-result.json
 */
import http from 'k6/http'
import { check } from 'k6'

const BASE = __ENV.BASE_URL || 'http://localhost:3210'

export const options = {
    scenarios: {
        ramp: {
            executor: 'ramping-arrival-rate',
            startRate: 5,
            timeUnit: '1s',
            preAllocatedVUs: 50,
            maxVUs: 200,
            stages: [
                { duration: '15s', target: 20 },   // 0→20 RPS
                { duration: '30s', target: 50 },   // 20→50 RPS
                { duration: '30s', target: 100 },  // 50→100 RPS
                { duration: '15s', target: 100 },  // hold 100
            ],
        },
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
    thresholds: {
        // 通过线（来自 perf-plan §3.1）：p95 < 2s, p99 < 5s, error < 1%
        'http_req_duration{name:render}': ['p(95)<2000', 'p(99)<5000'],
        'http_req_failed{name:render}': ['rate<0.01'],
    },
}

// 10 个 unique source 触发 cache miss + 部分 hit
const SOURCES = [
    '@startuml\nAlice -> Bob: hello\n@enduml',
    '@startuml\nactor U\nU -> System: query\n@enduml',
    '@startuml\nclass Animal\nclass Dog\nAnimal <|-- Dog\n@enduml',
    '@startuml\nstart\n:Process;\nstop\n@enduml',
    '@startuml\nleft to right direction\nactor C\nC -- (Browse)\nC -- (Buy)\n@enduml',
    '@startuml\nA -> B: 1\nB -> C: 2\nC -> D: 3\n@enduml',
    '@startuml\nstate Init\nstate Running\nInit --> Running\n@enduml',
    '@startuml\nparticipant Web\nparticipant Server\nWeb -> Server: req\nServer --> Web: 200\n@enduml',
    '@startuml\ncomponent Frontend\ncomponent Backend\nFrontend --> Backend\n@enduml',
    '@startuml\nrectangle Web\nrectangle DB\nWeb --> DB\n@enduml',
]

export default function () {
    const src = SOURCES[Math.floor(Math.random() * SOURCES.length)]
    const res = http.post(
        `${BASE}/api/draw/render`,
        JSON.stringify({ engine: 'plantuml', source: src, format: 'svg' }),
        { headers: { 'Content-Type': 'application/json' }, tags: { name: 'render' }, timeout: '30s' },
    )
    check(res, {
        'status 200': (r) => r.status === 200,
        'svg returned': (r) => (r.body || '').includes('<svg'),
        'has cache header': (r) => r.headers['X-Render-Cache'] !== undefined,
    })
}

export function handleSummary(data) {
    return {
        'perf-reports/k6-render-result.json': JSON.stringify(data, null, 2),
        stdout: textSummary(data),
    }
}

function textSummary(data) {
    const m = data.metrics
    const dur = m.http_req_duration?.values || {}
    const cnt = m.http_reqs?.values?.count || 0
    const rps = m.http_reqs?.values?.rate || 0
    const errRate = m.http_req_failed?.values?.rate || 0
    const checks = m.checks?.values || {}
    return `
==== S2 k6 render 压测结果 ====
总请求数:        ${cnt}
平均 RPS:        ${rps.toFixed(1)}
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
