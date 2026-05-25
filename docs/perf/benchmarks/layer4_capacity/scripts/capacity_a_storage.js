// Capacity Scenario A — Storage Capacity
//
// 问题：本机磁盘容量下，最大能容纳多少个上传项目？
//
// 自变量：累计 upload 数
// Ramp-up：每 10 分钟翻倍 (1 → 2 → 4 → 8 → 16 → 32 → 64 r/min)
// 主导准则：MinIO 磁盘 ≥ 85%（由 Prometheus 外部监控 + 离线拐点判定）
// 辅助：列表 API P95 > 5s, ConfirmUpload P95 > 5s
//
// 注意：实际拐点判定不在 k6 内完成，本剧本只负责"持续制造负载"，
// 真实磁盘水位监测和停止由外部脚本/人工触发。
//
// 必需 env:
//   API_URL                http(s)://host:port
//   AUTH_TOKEN             Bearer token
//   PROJECT_IDS            逗号分隔的预创建 project UUID 列表（至少 64 个）
//
// 可选 env:
//   CRITERIA_FILE          默认 ../config/criteria.json
//   OBJECT_PAYLOAD_KB      模拟上传字节数（默认 1024 = 1MB，不实际传给 MinIO）

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

const errorRate = new Rate('errors');
const uploadCompleteLatency = new Trend('upload_complete_latency');
const projectListLatency = new Trend('project_list_latency');
const uploadAttempts = new Counter('upload_attempts');

const BASE_URL = __ENV.API_URL || 'http://localhost:8080';
const TOKEN = __ENV.AUTH_TOKEN || '';
const PROJECT_IDS = (__ENV.PROJECT_IDS || '').split(',').filter(Boolean);

const CRITERIA_FILE = __ENV.CRITERIA_FILE || '../config/criteria.json';
const criteria = (function () {
  try {
    return JSON.parse(open(CRITERIA_FILE));
  } catch (_) {
    return { primary_thresholds: { error_rate_5xx: { value: 0.01 } } };
  }
})();

const ERROR_RATE_MAX = criteria.primary_thresholds?.error_rate_5xx?.value ?? 0.01;
const P95_LATENCY_MAX_MS = (criteria.primary_thresholds?.p95_latency_seconds_default?.value ?? 5.0) * 1000;

export const options = {
  scenarios: {
    storage_ramp: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1m',
      preAllocatedVUs: 5,
      maxVUs: 50,
      stages: [
        { target: 1, duration: '10m' },
        { target: 2, duration: '10m' },
        { target: 4, duration: '10m' },
        { target: 8, duration: '10m' },
        { target: 16, duration: '10m' },
        { target: 32, duration: '10m' },
        { target: 64, duration: '10m' },
      ],
    },
  },
  thresholds: {
    errors: [`rate<${ERROR_RATE_MAX}`],
    upload_complete_latency: [`p(95)<${P95_LATENCY_MAX_MS}`],
    project_list_latency: [`p(95)<${P95_LATENCY_MAX_MS}`],
  },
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
  uploadAttempts.add(1);
  const projectId = pickProjectId(__ITER);
  if (!projectId) {
    errorRate.add(true);
    return;
  }

  // Step 1: get presigned URL (purely server-side, no real MinIO PUT)
  const urlRes = http.post(`${BASE_URL}/api/v1/projects/${projectId}/upload-url`, null, {
    headers: headers(),
    timeout: '5s',
  });
  const urlOk = check(urlRes, { 'upload-url 2xx': (r) => r.status >= 200 && r.status < 300 });
  if (!urlOk) {
    errorRate.add(true);
    return;
  }

  // Step 2: simulate ConfirmUpload — we skip the actual S3 PUT (browser does it
  // in real life); we directly hit the confirm endpoint with a synthetic object key.
  const confirmRes = http.post(
    `${BASE_URL}/api/v1/projects/${projectId}/upload-complete`,
    JSON.stringify({ object_key: `projects/${projectId}/source.zip` }),
    { headers: headers(), timeout: '10s' }
  );
  uploadCompleteLatency.add(confirmRes.timings.duration);
  errorRate.add(confirmRes.status < 200 || confirmRes.status >= 300);

  // Step 3: every 10th iter, sample the listing endpoint to detect degradation
  if (__ITER % 10 === 0) {
    const listRes = http.get(`${BASE_URL}/api/v1/projects?page=1&size=100`, {
      headers: headers(),
      timeout: '10s',
    });
    projectListLatency.add(listRes.timings.duration);
  }

  sleep(0.5);
}

export function handleSummary(data) {
  return {
    stdout: JSON.stringify({
      scenario: 'capacity_a_storage',
      timestamp: new Date().toISOString(),
      metrics: {
        upload_attempts: data.metrics.upload_attempts?.values?.count || 0,
        upload_complete_p95: data.metrics.upload_complete_latency?.values?.['p(95)'] || 0,
        project_list_p95: data.metrics.project_list_latency?.values?.['p(95)'] || 0,
        error_rate: data.metrics.errors?.values?.rate || 0,
      },
    }, null, 2) + '\n',
  };
}
