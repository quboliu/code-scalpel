// Capacity Scenario B — Single-Language KG Analysis Concurrency
//
// 问题：单一语言下，最大可支持多少个并发的 KG 分析任务？
//
// 自变量：每分钟新发起 analyze 数（驱动 worker pool）
// Ramp-up：每 5 分钟 +1 (1 → 2 → 3 → ... 12)
// 主导准则：worker_job_queue_depth > arrival_rate * multiplier 持续 sustain_minutes
//          （由外部脚本对 Prometheus 时序判定）
// 辅助：advisory_lock_wait_seconds 均值 > 30s, analyze API P95 > 5s
//
// 必需 env:
//   API_URL                http(s)://host:port
//   AUTH_TOKEN             Bearer token
//   LANGUAGE               go | java | rust（用于选择 PROJECT_ID 池和判定主导 worker pool）
//   PROJECT_IDS_<LANG>     该语言下可触发分析的 project UUID 列表
//                          示例：PROJECT_IDS_GO=uuid1,uuid2,uuid3
//
// 可选 env:
//   CRITERIA_FILE          默认 ../config/criteria.json
//   MAX_ARRIVAL_RATE       默认 12（cap on ramp-up，避免无限制加压）

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

const errorRate = new Rate('errors');
const analyzeLatency = new Trend('analyze_latency');
const analyzeRequests = new Counter('analyze_requests');

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';
const TOKEN = __ENV.AUTH_TOKEN || '';
const LANGUAGE = (__ENV.LANGUAGE || 'go').toLowerCase();
const PROJECT_IDS = (__ENV[`PROJECT_IDS_${LANGUAGE.toUpperCase()}`] || '').split(',').filter(Boolean);
const MAX_ARRIVAL_RATE = parseInt(__ENV.MAX_ARRIVAL_RATE || '12', 10);

const CRITERIA_FILE = __ENV.CRITERIA_FILE || '../config/criteria.json';
const criteria = (function () {
  try { return JSON.parse(open(CRITERIA_FILE)); }
  catch (_) { return { primary_thresholds: { error_rate_5xx: { value: 0.01 } } }; }
})();

const ERROR_RATE_MAX = criteria.primary_thresholds?.error_rate_5xx?.value ?? 0.01;
const P95_LATENCY_MAX_MS = (criteria.primary_thresholds?.p95_latency_seconds_default?.value ?? 5.0) * 1000;

// Build ramp-up stages: arrival_rate goes 1, 2, ..., MAX_ARRIVAL_RATE, each step 5 min.
const stages = [];
for (let r = 1; r <= MAX_ARRIVAL_RATE; r++) {
  stages.push({ target: r, duration: '5m' });
}

export const options = {
  scenarios: {
    concurrency_ramp: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1m',
      preAllocatedVUs: 5,
      maxVUs: 100,
      stages,
    },
  },
  thresholds: {
    errors: [`rate<${ERROR_RATE_MAX}`],
    analyze_latency: [`p(95)<${P95_LATENCY_MAX_MS}`],
  },
  tags: { scenario: 'capacity_b', language: LANGUAGE },
};

function headers() {
  return {
    'Content-Type': 'application/json',
    'Authorization': TOKEN ? `Bearer ${TOKEN}` : '',
  };
}

function pickProjectId(iter) {
  if (PROJECT_IDS.length === 0) return '';
  return PROJECT_IDS[iter % PROJECT_IDS.length];
}

export default function () {
  analyzeRequests.add(1, { language: LANGUAGE });

  const projectId = pickProjectId(__ITER);
  if (!projectId) {
    errorRate.add(true);
    return;
  }

  // force=true bypasses per-project job dedup so we can drive arbitrary arrival
  // rates to find worker-pool / Neo4j-lock saturation, not just "one in-flight".
  const res = http.post(
    `${BASE_URL}/api/v1/projects/${projectId}/analyze`,
    JSON.stringify({ language: LANGUAGE, force: true }),
    { headers: headers(), timeout: '15s', tags: { language: LANGUAGE } }
  );

  analyzeLatency.add(res.timings.duration, { language: LANGUAGE });
  const ok = check(res, { 'analyze 2xx/202': (r) => r.status >= 200 && r.status < 300 });
  errorRate.add(!ok);

  sleep(0.1);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify({
      scenario: 'capacity_b_concurrency',
      language: LANGUAGE,
      max_arrival_rate: MAX_ARRIVAL_RATE,
      timestamp: new Date().toISOString(),
      metrics: {
        analyze_requests: data.metrics.analyze_requests?.values?.count || 0,
        analyze_p95: data.metrics.analyze_latency?.values?.['p(95)'] || 0,
        analyze_p99: data.metrics.analyze_latency?.values?.['p(99)'] || 0,
        error_rate: data.metrics.errors?.values?.rate || 0,
      },
      note: 'Knee detection runs offline against Prometheus codescalpel_worker_job_queue_depth — see detect-knee.py.',
    }, null, 2) + '\n',
  };
}
