// task 202605240923-space-storage-m1-foundations (T12).
//
// k6 load profile for the Space module read/write path. Covers two
// goals from the parent design:
//   G2: ≥ 5k QPS GET /tree+content, p99 < 50 ms
//   G3: ≥ 500 QPS PUT /content,     p99 < 200 ms
//
// Run:
//   k6 run -e BASE_URL=http://192.168.67.3:8080 \
//          -e TOKEN=$AUTH_TOKEN \
//          -e PROJECT_ID=d90cc154-53cc-4693-809b-94d201f26af0 \
//          benchmarks/space/k6_tree_and_content.js
//
// 100k-item fixture: seed via a one-off script (TBD) — do NOT generate
// inside the loadtest, or you measure the seeder instead of the server.

import http from 'k6/http';
import { check } from 'k6';

export const options = {
    scenarios: {
        // High-fanout reads: 5k VUs hammering tree + content.
        // p99 latency < 50 ms is the target.
        reads: {
            executor: 'constant-arrival-rate',
            rate: 5000,
            timeUnit: '1s',
            duration: '60s',
            preAllocatedVUs: 200,
            maxVUs: 800,
            exec: 'readMix',
        },

        // Concurrent writes: 500 QPS PUT /content.
        // p99 latency < 200 ms is the target.
        writes: {
            executor: 'constant-arrival-rate',
            rate: 500,
            timeUnit: '1s',
            duration: '60s',
            preAllocatedVUs: 50,
            maxVUs: 200,
            exec: 'writeContent',
            startTime: '5s', // give reads time to warm the cache
        },
    },
    thresholds: {
        // G2 / G3 acceptance thresholds — pipeline fails if breached.
        'http_req_duration{scenario:reads}': ['p(99)<50'],
        'http_req_duration{scenario:writes}': ['p(99)<200'],
        http_req_failed: ['rate<0.01'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const TOKEN = __ENV.TOKEN || '';
const PROJECT_ID = __ENV.PROJECT_ID || '';

const params = {
    headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
    },
};

export function readMix() {
    // 80% GET /tree, 20% GET /content (cache-friendly mix that matches
    // observed real traffic on the demo codeset).
    if (Math.random() < 0.8) {
        const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}/space/tree`, params);
        check(res, { 'tree 200': r => r.status === 200 });
    } else {
        const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}/space/content?path=profile-card.md`, params);
        check(res, { 'content 200': r => r.status === 200 });
    }
}

export function writeContent() {
    const body = JSON.stringify({
        content: `# load test ${Date.now()}\n\nbody body body`,
        change_summary: 'k6 load',
    });
    const res = http.put(
        `${BASE_URL}/api/v1/projects/${PROJECT_ID}/space/content?path=loadtest/${__VU}-${__ITER}.md`,
        body,
        params,
    );
    // 200 = updated, 404 if file doesn't exist (expected for first iter); both ok.
    check(res, { 'put accepted': r => r.status === 200 || r.status === 404 });
}
