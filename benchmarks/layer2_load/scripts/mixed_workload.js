import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// 自定义指标
const errorRate = new Rate('errors');
const readLatency = new Trend('read_latency');
const writeLatency = new Trend('write_latency');
const scenarioCounter = new Counter('scenario_requests');

export const options = {
  scenarios: {
    mixed_traffic: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '1m', target: 20 },   // 预热
        { duration: '3m', target: 100 },   // 峰值
        { duration: '1m', target: 0 },     // 降温
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<3000', 'p(99)<5000'],
    errors: ['rate<0.05'],
    read_latency: ['p(95)<2000'],
    write_latency: ['p(95)<5000'],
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

// 流量分布: 60% 读 / 20% 图分析 / 10% 任务 / 10% 其他
const scenarios = [
  { name: 'graph_browse', weight: 30, fn: graphBrowse },
  { name: 'graph_packages', weight: 15, fn: graphPackages },
  { name: 'graph_insights', weight: 15, fn: graphInsights },
  { name: 'graph_analysis', weight: 20, fn: graphAnalysis },
  { name: 'project_list', weight: 10, fn: projectList },
  { name: 'health_check', weight: 10, fn: healthCheck },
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

// --- 场景实现 ---

function graphBrowse() {
  const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}/graph`, {
    headers: getHeaders(),
    timeout: '10s',
  });
  readLatency.add(res.timings.duration);
  return res;
}

function graphPackages() {
  const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}/graph/packages`, {
    headers: getHeaders(),
    timeout: '10s',
  });
  readLatency.add(res.timings.duration);
  return res;
}

function graphInsights() {
  const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}/graph/insights`, {
    headers: getHeaders(),
    timeout: '10s',
  });
  readLatency.add(res.timings.duration);
  return res;
}

function graphAnalysis() {
  const endpoints = [
    '/graph/analysis/packages',
    '/graph/analysis/call-hotspots',
    '/graph/analysis/complexity',
  ];
  const path = endpoints[Math.floor(Math.random() * endpoints.length)];
  const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}${path}`, {
    headers: getHeaders(),
    timeout: '10s',
  });
  readLatency.add(res.timings.duration);
  return res;
}

function projectList() {
  const res = http.get(`${BASE_URL}/api/v1/projects`, {
    headers: getHeaders(),
    timeout: '5s',
  });
  readLatency.add(res.timings.duration);
  return res;
}

function healthCheck() {
  const res = http.get(`${BASE_URL}/health`, { timeout: '2s' });
  readLatency.add(res.timings.duration);
  return res;
}

// --- 主执行函数 ---

export default function () {
  const scenario = weightedSelect(scenarios);
  scenarioCounter.add(1, { scenario: scenario.name });

  const res = scenario.fn();

  const success = check(res, {
    'status is 2xx': (r) => r.status >= 200 && r.status < 300,
  });
  errorRate.add(!success);

  sleep(Math.random() * 1); // 随机间隔 0-1s
}

export function handleSummary(data) {
  const summary = {
    scenario: 'mixed_workload',
    timestamp: new Date().toISOString(),
    metrics: {
      total_requests: data.metrics.http_reqs?.values?.count || 0,
      http_req_duration_avg: data.metrics.http_req_duration?.values?.avg || 0,
      http_req_duration_p95: data.metrics.http_req_duration?.values?.['p(95)'] || 0,
      http_req_duration_p99: data.metrics.http_req_duration?.values?.['p(99)'] || 0,
      error_rate: data.metrics.errors?.values?.rate || 0,
      read_latency_p95: data.metrics.read_latency?.values?.['p(95)'] || 0,
    },
  };
  return {
    stdout: JSON.stringify(summary, null, 2) + '\n',
  };
}
