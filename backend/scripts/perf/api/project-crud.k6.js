// Code Scalpel API loadtest: project CRUD path.
// Source design: docs/engineering/perf/0002-api-loadtest.md section 4.
//
// Observability run:
//   k6 run --no-fail-on-thresholds \
//     -e BASE_URL=http://localhost:8080 \
//     -e EMAIL=admin@codescalpel.local \
//     -e PASSWORD=Admin123456! \
//     --tag git_sha=$(git rev-parse --short HEAD) \
//     --out json=runs/project-crud.json \
//     scripts/perf/api/project-crud.k6.js

import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const EMAIL = __ENV.EMAIL || 'admin@codescalpel.local';
const PASSWORD = __ENV.PASSWORD || 'Admin123456!';
const PROFILE = __ENV.PROFILE || 'smoke';

const profiles = {
  smoke: {
    stages: [
      { duration: '10s', target: 5 },
      { duration: '40s', target: 30 },
      { duration: '10s', target: 0 },
    ],
  },
  standard: {
    stages: [
      { duration: '30s', target: 50 },
      { duration: '4m', target: 200 },
      { duration: '30s', target: 0 },
    ],
  },
  long: {
    stages: [
      { duration: '2m', target: 100 },
      { duration: '25m', target: 500 },
      { duration: '3m', target: 0 },
    ],
  },
};

const cfg = profiles[PROFILE];
if (!cfg) {
  throw new Error(`unknown PROFILE: ${PROFILE}`);
}

const createLatency = new Trend('cs_project_create_latency', true);
const listLatency = new Trend('cs_project_list_latency', true);
const getLatency = new Trend('cs_project_get_latency', true);
const errors = new Counter('cs_business_errors');

export const options = {
  scenarios: {
    project_crud: {
      executor: 'ramping-vus',
      stages: cfg.stages,
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{group:::create}': ['p(95)<200', 'p(99)<500'],
    'http_req_duration{group:::list}': ['p(95)<100', 'p(99)<300'],
    'http_req_duration{group:::get}': ['p(95)<80', 'p(99)<200'],
    cs_business_errors: ['count<10'],
  },
  tags: { domain: 'api_loadtest', scenario: 'project_crud', profile: PROFILE },
};

export function setup() {
  const res = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
    email: EMAIL,
    password: PASSWORD,
  }), { headers: { 'Content-Type': 'application/json' } });

  const ok = check(res, { 'login 200': (r) => r.status === 200 });
  if (!ok) {
    throw new Error(`login failed: ${res.status} ${res.body}`);
  }

  const body = res.json();
  return { token: body.token || body.access_token };
}

export default function (data) {
  const headers = {
    Authorization: `Bearer ${data.token}`,
    'Content-Type': 'application/json',
  };

  let projectId;

  group('create', () => {
    const payload = JSON.stringify({
      name: `perf-${randomString(8)}`,
      description: 'k6 generated',
      visibility: 'private',
      source_type: 'zip_upload',
      language: 'go',
    });
    const res = http.post(`${BASE_URL}/api/v1/projects`, payload, { headers });
    createLatency.add(res.timings.duration);
    const ok = check(res, { 'create 200/201': (r) => r.status === 200 || r.status === 201 });
    if (!ok) {
      errors.add(1);
      return;
    }
    projectId = res.json('id');
  });

  group('list', () => {
    const res = http.get(`${BASE_URL}/api/v1/projects`, { headers });
    listLatency.add(res.timings.duration);
    if (!check(res, { 'list 200': (r) => r.status === 200 })) {
      errors.add(1);
    }
  });

  if (projectId) {
    group('get', () => {
      const res = http.get(`${BASE_URL}/api/v1/projects/${projectId}`, { headers });
      getLatency.add(res.timings.duration);
      if (!check(res, { 'get 200': (r) => r.status === 200 })) {
        errors.add(1);
      }
    });

    http.del(`${BASE_URL}/api/v1/projects/${projectId}`, null, { headers });
  }

  sleep(1);
}

export function handleSummary(data) {
  const metrics = data.metrics;
  const duration = data.state.testRunDurationMs;
  const failedRate = metrics.http_req_failed.values.rate * 100;
  const durationP95 = metrics.http_req_duration.values['p(95)'];
  const durationP99 = metrics.http_req_duration.values['p(99)'];
  const createP95 = optionalP95(metrics.cs_project_create_latency);
  const listP95 = optionalP95(metrics.cs_project_list_latency);
  const getP95 = optionalP95(metrics.cs_project_get_latency);
  const businessErrors = metrics.cs_business_errors?.values.count || 0;
  const timestamp = new Date().toISOString();

  const markdown = `# k6 project-crud summary (${timestamp})

- profile: ${PROFILE}
- duration_ms: ${duration}
- iterations: ${metrics.iterations.values.count}
- http_req_failed_percent: ${failedRate.toFixed(2)}
- http_req_duration_p95_ms: ${durationP95.toFixed(1)}
- http_req_duration_p99_ms: ${durationP99.toFixed(1)}
- create_p95_ms: ${createP95}
- list_p95_ms: ${listP95}
- get_p95_ms: ${getP95}
- business_errors: ${businessErrors}
`;

  return {
    stdout: markdown,
    'summary.json': JSON.stringify(data),
    'summary.md': markdown,
  };
}

function optionalP95(metric) {
  const value = metric?.values?.['p(95)'];
  return value === undefined ? 'n/a' : value.toFixed(1);
}

function randomString(length) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let i = 0; i < length; i += 1) {
    value += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return value;
}
