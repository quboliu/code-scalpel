// Capacity Scenario D — Long-Duration Soak
//
// 问题：12-24h 中等负载下，系统是否有内存泄漏 / 连接泄漏 / 累积退化？
//
// 设计：constant-arrival-rate，速率 = SOAK_TARGET_VUS（约为 B 拐点 C_max 的 70%）
// 持续 SOAK_HOURS 小时。本剧本不内置拐点判定，由外部对比首小时 vs 末小时的
// RSS / 连接数 / P95 趋势。
//
// 必需 env:
//   API_URL, AUTH_TOKEN
//   PROJECT_IDS              逗号分隔的 project UUID 列表
//   SOAK_TARGET_VUS          稳态 arrival rate (per minute)
//
// 可选 env:
//   SOAK_HOURS               默认 12
//   CRITERIA_FILE            默认 ../config/criteria.json

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

const errorRate = new Rate('errors');
const requestLatency = new Trend('request_latency');
const requestCount = new Counter('requests');

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';
const TOKEN = __ENV.AUTH_TOKEN || '';
const PROJECT_IDS = (__ENV.PROJECT_IDS || '').split(',').filter(Boolean);
const SOAK_TARGET_VUS = parseInt(__ENV.SOAK_TARGET_VUS || '4', 10);
const SOAK_HOURS = parseInt(__ENV.SOAK_HOURS || '12', 10);

const CRITERIA_FILE = __ENV.CRITERIA_FILE || '../config/criteria.json';
const criteria = (function () {
  try { return JSON.parse(open(CRITERIA_FILE)); }
  catch (_) { return { primary_thresholds: { error_rate_5xx: { value: 0.01 } } }; }
})();
const ERROR_RATE_MAX = criteria.primary_thresholds?.error_rate_5xx?.value ?? 0.01;
const P95_LATENCY_MAX_MS = (criteria.primary_thresholds?.p95_latency_seconds_default?.value ?? 5.0) * 1000;

export const options = {
  scenarios: {
    soak: {
      executor: 'constant-arrival-rate',
      rate: SOAK_TARGET_VUS,
      timeUnit: '1m',
      duration: `${SOAK_HOURS}h`,
      preAllocatedVUs: SOAK_TARGET_VUS * 2,
      maxVUs: SOAK_TARGET_VUS * 5,
    },
  },
  thresholds: {
    errors: [`rate<${ERROR_RATE_MAX}`],
    request_latency: [`p(95)<${P95_LATENCY_MAX_MS}`],
  },
};

function headers() {
  return {
    'Content-Type': 'application/json',
    'Authorization': TOKEN ? `Bearer ${TOKEN}` : '',
  };
}

function pickId(iter) {
  if (PROJECT_IDS.length === 0) return '';
  return PROJECT_IDS[iter % PROJECT_IDS.length];
}

// Soak workload is intentionally mixed: 50% analyze, 50% graph read.
export default function () {
  const projectId = pickId(__ITER);
  if (!projectId) { errorRate.add(true); return; }

  const flip = __ITER % 2 === 0;
  let res;
  if (flip) {
    res = http.post(
      `${BASE_URL}/api/v1/projects/${projectId}/analyze`,
      JSON.stringify({ language: __ENV.LANGUAGE || 'go', force: true }),
      { headers: headers(), timeout: '15s' }
    );
  } else {
    res = http.get(`${BASE_URL}/api/v1/projects/${projectId}/graph/catalog`, {
      headers: headers(),
      timeout: '10s',
    });
  }
  requestCount.add(1);
  requestLatency.add(res.timings.duration);
  const ok = check(res, { '2xx': (r) => r.status >= 200 && r.status < 300 });
  errorRate.add(!ok);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify({
      scenario: 'capacity_d_soak',
      soak_hours: SOAK_HOURS,
      target_rate: SOAK_TARGET_VUS,
      timestamp: new Date().toISOString(),
      metrics: {
        requests: data.metrics.requests?.values?.count || 0,
        latency_p95: data.metrics.request_latency?.values?.['p(95)'] || 0,
        latency_p99: data.metrics.request_latency?.values?.['p(99)'] || 0,
        error_rate: data.metrics.errors?.values?.rate || 0,
      },
      note: 'External analysis: compare first-hour vs last-hour RSS / connection-count / latency trends.',
    }, null, 2) + '\n',
  };
}
