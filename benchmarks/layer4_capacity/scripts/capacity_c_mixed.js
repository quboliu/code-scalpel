// Capacity Scenario C — Multi-Language Mixed Concurrency
//
// 问题：三个语言 worker 池同时受压时，Neo4j 是否成为共享瓶颈？综合并发上限？
//
// 设计：3 个独立 scenario，每个对应一个语言；ramp-up 同 B 但权重 4:2:2（沿用
// mixed_workload.js 的权重）。Neo4j 共享 + advisory lock 语言粒度互不干扰，
// 通过对比 (C_go, C_java, C_rust) 与单语言 B 的 C_max 之比，判定 Neo4j 是否
// 成为共享瓶颈。
//
// 必需 env:
//   API_URL, AUTH_TOKEN
//   PROJECT_IDS_GO / PROJECT_IDS_JAVA / PROJECT_IDS_RUST
//
// 可选 env:
//   CRITERIA_FILE          默认 ../config/criteria.json

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

const errorRate = new Rate('errors');
const analyzeLatencyGo = new Trend('analyze_latency_go');
const analyzeLatencyJava = new Trend('analyze_latency_java');
const analyzeLatencyRust = new Trend('analyze_latency_rust');
const analyzeRequests = new Counter('analyze_requests_mixed');

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';
const TOKEN = __ENV.AUTH_TOKEN || '';
const IDS = {
  go: (__ENV.PROJECT_IDS_GO || '').split(',').filter(Boolean),
  java: (__ENV.PROJECT_IDS_JAVA || '').split(',').filter(Boolean),
  rust: (__ENV.PROJECT_IDS_RUST || '').split(',').filter(Boolean),
};

const CRITERIA_FILE = __ENV.CRITERIA_FILE || '../config/criteria.json';
const criteria = (function () {
  try { return JSON.parse(open(CRITERIA_FILE)); }
  catch (_) { return { primary_thresholds: { error_rate_5xx: { value: 0.01 } } }; }
})();
const ERROR_RATE_MAX = criteria.primary_thresholds?.error_rate_5xx?.value ?? 0.01;
const P95_LATENCY_MAX_MS = (criteria.primary_thresholds?.p95_latency_seconds_default?.value ?? 5.0) * 1000;

// Weighted ramp-up: each language scales by its weight. Total weight 8 (4+2+2).
function rampStages(weight, maxArrival) {
  const stages = [];
  // Each step adds `weight` arrivals/min, 5 min duration. Stops at maxArrival.
  for (let target = weight; target <= maxArrival; target += weight) {
    stages.push({ target, duration: '5m' });
  }
  return stages;
}

const MAX_ARRIVAL = parseInt(__ENV.MAX_ARRIVAL_RATE || '24', 10);

export const options = {
  scenarios: {
    go_lane: {
      executor: 'ramping-arrival-rate',
      startRate: 4,
      timeUnit: '1m',
      preAllocatedVUs: 5,
      maxVUs: 50,
      stages: rampStages(4, MAX_ARRIVAL),
      exec: 'analyzeGo',
    },
    java_lane: {
      executor: 'ramping-arrival-rate',
      startRate: 2,
      timeUnit: '1m',
      preAllocatedVUs: 3,
      maxVUs: 30,
      stages: rampStages(2, MAX_ARRIVAL / 2),
      exec: 'analyzeJava',
    },
    rust_lane: {
      executor: 'ramping-arrival-rate',
      startRate: 2,
      timeUnit: '1m',
      preAllocatedVUs: 3,
      maxVUs: 30,
      stages: rampStages(2, MAX_ARRIVAL / 2),
      exec: 'analyzeRust',
    },
  },
  thresholds: {
    errors: [`rate<${ERROR_RATE_MAX}`],
    analyze_latency_go: [`p(95)<${P95_LATENCY_MAX_MS}`],
    analyze_latency_java: [`p(95)<${P95_LATENCY_MAX_MS}`],
    analyze_latency_rust: [`p(95)<${P95_LATENCY_MAX_MS}`],
  },
};

function headers() {
  return {
    'Content-Type': 'application/json',
    'Authorization': TOKEN ? `Bearer ${TOKEN}` : '',
  };
}

function doAnalyze(language, idsKey, latencyMetric) {
  const ids = IDS[idsKey];
  if (!ids || ids.length === 0) { errorRate.add(true); return; }
  const projectId = ids[__ITER % ids.length];

  analyzeRequests.add(1, { language });
  // force=true bypasses per-project job dedup
  const res = http.post(
    `${BASE_URL}/api/v1/projects/${projectId}/analyze`,
    JSON.stringify({ language, force: true }),
    { headers: headers(), timeout: '15s', tags: { language } }
  );
  latencyMetric.add(res.timings.duration);
  const ok = check(res, { 'analyze 2xx/202': (r) => r.status >= 200 && r.status < 300 });
  errorRate.add(!ok);

  sleep(0.1);
}

export function analyzeGo()   { doAnalyze('go',   'go',   analyzeLatencyGo); }
export function analyzeJava() { doAnalyze('java', 'java', analyzeLatencyJava); }
export function analyzeRust() { doAnalyze('rust', 'rust', analyzeLatencyRust); }

export function handleSummary(data) {
  return {
    stdout: JSON.stringify({
      scenario: 'capacity_c_mixed',
      timestamp: new Date().toISOString(),
      metrics: {
        analyze_requests: data.metrics.analyze_requests_mixed?.values?.count || 0,
        analyze_p95_go: data.metrics.analyze_latency_go?.values?.['p(95)'] || 0,
        analyze_p95_java: data.metrics.analyze_latency_java?.values?.['p(95)'] || 0,
        analyze_p95_rust: data.metrics.analyze_latency_rust?.values?.['p(95)'] || 0,
        error_rate: data.metrics.errors?.values?.rate || 0,
      },
      note: 'Compare per-language C_max with single-language B results to detect Neo4j shared-bottleneck.',
    }, null, 2) + '\n',
  };
}
