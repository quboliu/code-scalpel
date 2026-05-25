import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// 自定义指标
const errorRate = new Rate('errors');
const graphLatency = new Trend('graph_query_latency');

export const options = {
  scenarios: {
    graph_browse: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: 10 },  // 预热
        { duration: '2m', target: 50 },   // 峰值
        { duration: '30s', target: 0 },   // 降温
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<2000', 'p(99)<5000'],
    errors: ['rate<0.05'],
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';
const TOKEN = __ENV.AUTH_TOKEN || '';
const PROJECT_ID = __ENV.PROJECT_ID || '';

function getHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (TOKEN) {
    headers['Authorization'] = `Bearer ${TOKEN}`;
  }
  return headers;
}

// 端点权重分布（模拟真实访问模式）
const endpoints = [
  { path: `/api/v1/projects/${PROJECT_ID}/graph`, weight: 20 },
  { path: `/api/v1/projects/${PROJECT_ID}/graph/packages`, weight: 25 },
  { path: `/api/v1/projects/${PROJECT_ID}/graph/insights`, weight: 15 },
  { path: `/api/v1/projects/${PROJECT_ID}/graph/catalog/summary`, weight: 15 },
  { path: `/api/v1/projects/${PROJECT_ID}/graph/analysis/packages`, weight: 15 },
  { path: `/api/v1/projects/${PROJECT_ID}/graph/analysis/call-hotspots`, weight: 10 },
];

function weightedSelect(items) {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  let random = Math.random() * totalWeight;
  for (const item of items) {
    random -= item.weight;
    if (random <= 0) return item;
  }
  return items[items.length - 1];
}

export default function () {
  const endpoint = weightedSelect(endpoints);
  const url = `${BASE_URL}${endpoint.path}`;

  const res = http.get(url, { headers: getHeaders(), timeout: '10s' });

  const success = check(res, {
    'status is 200': (r) => r.status === 200,
    'response time < 2s': (r) => r.timings.duration < 2000,
  });

  errorRate.add(!success);
  graphLatency.add(res.timings.duration);

  sleep(Math.random() * 0.5); // 随机间隔 0-500ms
}

export function handleSummary(data) {
  const summary = {
    scenario: 'graph_queries',
    timestamp: new Date().toISOString(),
    metrics: {
      http_reqs: data.metrics.http_reqs?.values?.count || 0,
      http_req_duration_p95: data.metrics.http_req_duration?.values?.['p(95)'] || 0,
      http_req_duration_p99: data.metrics.http_req_duration?.values?.['p(99)'] || 0,
      error_rate: data.metrics.errors?.values?.rate || 0,
    },
  };
  return {
    stdout: JSON.stringify(summary, null, 2) + '\n',
  };
}
