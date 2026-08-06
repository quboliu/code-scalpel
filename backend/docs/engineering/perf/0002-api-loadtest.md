# 0002 — API 压测方案（k6）

> 状态：设计稿（Draft）
> 版本：v1.1-p0.4-design-r1
> 关联：`0001-perf-benchmark-overview.md` §1.2
> 工作目录：`scripts/perf/api/`（实施时新建）

---

## 1. 范围

CS API server（`pkg/api/router.go`）目前注册了 15+ 模块、200+ endpoint。本设计**不**对所有 endpoint 压测，仅圈定影响用户体验的核心路径（auth / project / files / graph / agent / diagrams），每模块挑 3-5 个 endpoint。

非范围：
- WebSocket / SSE 长连接（Hocuspocus / Agent SSE）→ 走专门 stress test，本设计仅留接口
- 内部 sidecar（plantuml-server / d2-renderer）→ 它们的负载由 frontend 间接产生，不直接压测
- MCP server（`cmd/mcp/`）→ 走 Neo4j benchmark（`0004`）覆盖底层查询

---

## 2. 工具选择 ADR

### 2.1 候选对比

| 维度 | k6 | wrk | vegeta | hey |
|---|---|---|---|---|
| 脚本可编程 | ✅ JS（goja）| ❌ Lua 字串拼接 | 部分（Go API）| ❌ 仅 CLI flag |
| 多场景编排 | ✅ scenarios | ❌ | ❌ | ❌ |
| CI 友好 | ✅ thresholds → exit code | 仅 stdout | ✅ JSON | 仅 stdout |
| HTTP/2 / WebSocket | ✅ | ❌ | ❌ | ❌ |
| 上下文（cookie / token）| ✅ shared setup | ❌ | 手动 | ❌ |
| 输出格式 | JSON / CSV / Prometheus / InfluxDB | text | text / JSON / binary | text / CSV |
| 中文文档 | 一般 | 弱 | 弱 | 弱 |
| 维护活跃度 | 高（Grafana Labs 维护）| 中 | 中 | 低 |
| 单机最大 RPS | 数十万（内置 Go runtime）| > 50 万（C + epoll）| 数万 | 数万 |

### 2.2 决策：选 k6

- CS 多场景（auth setup → 业务调用）天然适合 k6 的 `setup() + default()` 范式
- `thresholds` 可以直接作为 PR gate 的 exit code（fail-on-regression 自然实现）
- k6 JSON output 可以直接被 `jq` 解析后写 Postgres `benchmark_runs.metrics`
- wrk 极致 RPS 优势在 CS 场景不重要（瓶颈是后端 Neo4j / Postgres，不是 client）

**单一压测工具原则**：CS 不引第二个 loadgen，所有 HTTP 压测统一走 k6（vegeta/hey 仅在 debug 时临时用）。

### 2.3 部署形态

- 本地 / CI：单进程 `k6 run`
- 不引 k6 Cloud / k6 Operator（成本 + 数据外流）
- 未来如果分布式压测，再评估 k6 Operator（K8s）

---

## 3. 关键 API 场景清单

按 README §5.2 模块走。每个 endpoint 给出 **方法 / 路径 / 频度 / SLO**。

### 3.1 Auth（`pkg/api/auth/`）

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| POST | `/api/v1/auth/login` | 登录 | 300 ms | 含 bcrypt 校验，慢 |
| POST | `/api/v1/auth/register` | 注册 | 500 ms | 含密码 hash |
| GET | `/api/v1/auth/me` | token 校验 + 当前用户 | 50 ms | 高频，几乎每个 page load |

### 3.2 Project（Codeset，`pkg/api/project/`）

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| GET | `/api/v1/projects` | 列表 | 100 ms | 每用户每次进 dashboard |
| POST | `/api/v1/projects` | 创建 | 200 ms | 写 Postgres + 触发 init |
| GET | `/api/v1/projects/:id` | 详情 | 80 ms | 进入 codeset 必跑 |
| DELETE | `/api/v1/projects/:id` | 删除 | 300 ms | 含 Neo4j 子图删除 |

### 3.3 Files（`pkg/api/files/`）

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| GET | `/api/v1/projects/:id/files` | 文件树 | 200 ms | 大项目 30k 文件，需 cache |
| GET | `/api/v1/projects/:id/files/content` | 文件内容 | 150 ms | S3 / MinIO 拉取 |
| POST | `/api/v1/projects/:id/upload-url` | 拿 presigned URL | 100 ms | 上传前置 |

### 3.4 Graph（`pkg/api/graph/`）

实际路由见 `pkg/api/graph/handler.go:632-644`。

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| GET | `/api/v1/projects/:id/graph` | 拉子图 | 500 ms | 默认 maxNodes ≤ 500 |
| GET | `/api/v1/projects/:id/graph/catalog/summary` | 类型计数 | 200 ms | aggregation |
| GET | `/api/v1/projects/:id/graph/catalog` | 分页实体列表 | 300 ms | 含 search |
| GET | `/api/v1/projects/:id/graph/insights` | 项目 insights | 800 ms | 预构建 cache 命中应 < 100 ms |
| POST | `/api/v1/projects/:id/graph/query` | 自定义 cypher | 1000 ms | `0004` 重点 benchmark |

### 3.5 Agent（`pkg/api/agent/`）

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| POST | `/api/v1/projects/:id/agent/sessions` | 启动 session | 500 ms | 不含 LLM 调用本身（异步 SSE）|
| GET | `/api/v1/agent/sessions/:id` | 查询状态 | 100 ms | 轮询友好 |
| GET | `/api/v1/agent/sessions/:id/events` | SSE 流 | 首字节 < 200 ms | 长连接，不压 throughput 只压 first-byte |

### 3.6 Diagrams（`pkg/api/diagramset/`、`pkg/api/drawchat/`）

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| GET | `/api/v1/diagram-sets` | 列表 | 150 ms | dashboard 必跑 |
| GET | `/api/v1/diagram-sets/:id` | 详情 | 200 ms | 含 thumbnail URL |
| POST | `/api/v1/render/plantuml` | PlantUML 渲染 | 2000 ms | sidecar 调用，慢 |

### 3.7 Observability（`pkg/api/observability/`）

| 方法 | 路径 | 用户行为 | SLO（p95）| 备注 |
|---|---|---|---|---|
| GET | `/api/v1/observability/overview` | 总览 | 300 ms | rate-limited (0.2/s)，跑测试要降并发 |

---

## 4. 压测脚本范式

### 4.1 目录结构

```
scripts/perf/api/
├── lib/
│   ├── auth.js         # 共享 login helper
│   ├── config.js       # base URL / 默认参数
│   └── thresholds.js   # 默认 SLO 阈值（与 §3 一致）
├── scenarios/
│   ├── login.k6.js
│   ├── project-crud.k6.js
│   ├── graph-read.k6.js
│   ├── files-tree.k6.js
│   └── agent-session-start.k6.js
├── full-suite.k6.js    # 一次跑全部场景（nightly / release 用）
└── README.md
```

### 4.2 完整 k6 脚本 demo（可直接跑）

下面这份脚本展示 **auth setup → 业务调用 → SLO 阈值 → JSON 输出**全套范式。保存为 `scripts/perf/api/scenarios/project-crud.k6.js`：

```javascript
// scripts/perf/api/scenarios/project-crud.k6.js
//
// Code Scalpel API loadtest — project CRUD path.
//
// 跑法（PR smoke 档）：
//   k6 run -e BASE_URL=http://localhost:8080 \
//          -e EMAIL=admin@codescalpel.local \
//          -e PASSWORD=Admin123456! \
//          --tag git_sha=$(git rev-parse --short HEAD) \
//          --out json=runs/project-crud.json \
//          scripts/perf/api/scenarios/project-crud.k6.js
//
// 跑法（nightly 标准档，覆盖默认 options）：
//   k6 run -e PROFILE=standard ... 同上

import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import { randomString } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

// ─── Config ─────────────────────────────────────────────────────────────────
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const EMAIL    = __ENV.EMAIL    || 'admin@codescalpel.local';
const PASSWORD = __ENV.PASSWORD || 'Admin123456!';
const PROFILE  = __ENV.PROFILE  || 'smoke';   // 'smoke' | 'standard' | 'long'

// ─── Profile-driven load shape ─────────────────────────────────────────────
const profiles = {
  smoke: {
    stages: [
      { duration: '10s', target: 5  },
      { duration: '40s', target: 30 },
      { duration: '10s', target: 0  },
    ],
    rps_target: 30,
  },
  standard: {
    stages: [
      { duration: '30s',  target: 50  },
      { duration: '4m',   target: 200 },
      { duration: '30s',  target: 0   },
    ],
    rps_target: 200,
  },
  long: {
    stages: [
      { duration: '2m',   target: 100 },
      { duration: '25m',  target: 500 },
      { duration: '3m',   target: 0   },
    ],
    rps_target: 500,
  },
};

const cfg = profiles[PROFILE];
if (!cfg) throw new Error(`Unknown PROFILE: ${PROFILE}`);

// ─── Custom metrics ────────────────────────────────────────────────────────
const createLatency = new Trend('cs_project_create_latency', true);
const listLatency   = new Trend('cs_project_list_latency',   true);
const getLatency    = new Trend('cs_project_get_latency',    true);
const errors        = new Counter('cs_business_errors');

// ─── k6 options ────────────────────────────────────────────────────────────
export const options = {
  scenarios: {
    project_crud: {
      executor: 'ramping-vus',
      stages: cfg.stages,
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    'http_req_failed':            ['rate<0.01'],                  // < 1% error
    'http_req_duration{group:::create}': ['p(95)<200', 'p(99)<500'],
    'http_req_duration{group:::list}':   ['p(95)<100', 'p(99)<300'],
    'http_req_duration{group:::get}':    ['p(95)<80',  'p(99)<200'],
    'cs_business_errors':         ['count<10'],
  },
  // 用 tags 把 git_sha / branch 带进每条样本，方便后处理写 benchmark_runs
  tags: { domain: 'api_loadtest', scenario: 'project_crud', profile: PROFILE },
};

// ─── Setup: 拿一次性 JWT，VU 间共享 ─────────────────────────────────────────
export function setup() {
  const res = http.post(`${BASE_URL}/api/v1/auth/login`, JSON.stringify({
    email: EMAIL, password: PASSWORD,
  }), { headers: { 'Content-Type': 'application/json' } });

  check(res, { 'login 200': (r) => r.status === 200 }) || (() => {
    throw new Error(`login failed: ${res.status} ${res.body}`);
  })();

  const body = res.json();
  return { token: body.token || body.access_token };  // 兼容两种 field
}

// ─── VU 主体 ────────────────────────────────────────────────────────────────
export default function (data) {
  const headers = {
    'Authorization': `Bearer ${data.token}`,
    'Content-Type':  'application/json',
  };

  let projectId;

  group('create', () => {
    // create endpoint 必填字段（参考 pkg/api/project/dto.go CreateProjectRequest）:
    //   name (required)
    //   visibility (required, oneof: public/private)
    //   source_type (required, oneof: git_url/zip_upload)
    //   language (optional but recommended)
    // 缺 visibility/source_type 会触发 400 Bad Request → k6 thresholds 100% 失败
    const payload = JSON.stringify({
      name:        `perf-${randomString(8)}`,
      description: 'k6 generated',
      visibility:  'private',
      source_type: 'zip_upload',
      language:    'go',
    });
    const r = http.post(`${BASE_URL}/api/v1/projects`, payload, { headers });
    createLatency.add(r.timings.duration);
    const ok = check(r, { 'create 200/201': (r) => r.status === 200 || r.status === 201 });
    if (!ok) errors.add(1);
    if (ok) projectId = r.json('id');
  });

  group('list', () => {
    const r = http.get(`${BASE_URL}/api/v1/projects`, { headers });
    listLatency.add(r.timings.duration);
    if (!check(r, { 'list 200': (r) => r.status === 200 })) errors.add(1);
  });

  if (projectId) {
    group('get', () => {
      const r = http.get(`${BASE_URL}/api/v1/projects/${projectId}`, { headers });
      getLatency.add(r.timings.duration);
      if (!check(r, { 'get 200': (r) => r.status === 200 })) errors.add(1);
    });

    // 清理（不计入 latency）
    http.del(`${BASE_URL}/api/v1/projects/${projectId}`, null, { headers });
  }

  sleep(1);  // 节流，模拟用户思考时间
}

// ─── Teardown ───────────────────────────────────────────────────────────────
export function teardown(data) {
  // 这里可以登出 / 清理；若 stateless JWT 则无需
}

// ─── handleSummary: 把汇总写一份 markdown 便于贴 PR ──────────────────────────
export function handleSummary(data) {
  const ts = new Date().toISOString();
  const m  = data.metrics;
  const md = `# k6 project-crud summary (${ts})

- profile:        \`${PROFILE}\`
- duration:       ${data.state.testRunDurationMs} ms
- iterations:     ${m.iterations.values.count}
- http_req_failed (rate): ${(m.http_req_failed.values.rate * 100).toFixed(2)}%
- http_req_duration p95:  ${m.http_req_duration.values['p(95)'].toFixed(1)} ms
- http_req_duration p99:  ${m.http_req_duration.values['p(99)'].toFixed(1)} ms
- create p95:             ${m.cs_project_create_latency?.values['p(95)']?.toFixed(1)} ms
- list   p95:             ${m.cs_project_list_latency?.values['p(95)']?.toFixed(1)} ms
- get    p95:             ${m.cs_project_get_latency?.values['p(95)']?.toFixed(1)} ms
- business errors:        ${m.cs_business_errors?.values.count || 0}
`;
  return {
    'stdout': md,
    'summary.json': JSON.stringify(data),
    'summary.md':   md,
  };
}
```

### 4.3 标准 metric 集合

每个 k6 脚本至少暴露以下 metric（便于跨 scenario 统一汇总）：

| metric 名 | 类型 | 说明 |
|---|---|---|
| `http_req_duration` | builtin Trend | 总 latency，按 group / status 切片 |
| `http_req_failed` | builtin Rate | 失败率 |
| `iterations` | builtin Counter | 总迭代数 |
| `vus` | builtin Gauge | 实时并发 |
| `cs_<scenario>_<step>_latency` | Trend (custom) | 业务粒度 latency |
| `cs_business_errors` | Counter (custom) | 业务级失败计数 |

---

## 5. SLO 与验收

### 5.1 全 endpoint SLO 表（v1.1 baseline）

⚠️ **上表是设计目标值（v1.1 实施前拍板的预期），不是当前实测值。
PR-gate 真实阈值必须从 §6 baseline 采集流程 step 5 收完实测后，按"实测中位数 × 1.3 倍 buffer"
反算入库，再由 §5.3 引用。在 baseline 入库前禁止把目标值直接当 PR-gate fail-on-regression 阈值
（agy r3 review C3 blocker 2 明确警告：会引起 CI 大面积假阳性）。**

把 §3 的所有 endpoint 汇总成一张表，作为 PR-gate 阈值反算的初始设计参考：

| Endpoint | p50 | p95 | p99 | RPS @ 200 VU | error rate |
|---|---|---|---|---|---|
| `POST /auth/login` | 100 ms | 300 ms | 600 ms | ≥ 80 | < 0.1% |
| `GET /auth/me` | 15 ms | 50 ms | 120 ms | ≥ 300 | < 0.1% |
| `GET /projects` | 30 ms | 100 ms | 250 ms | ≥ 200 | < 0.1% |
| `POST /projects` | 50 ms | 200 ms | 500 ms | ≥ 100 | < 0.1% |
| `GET /projects/:id` | 25 ms | 80 ms | 200 ms | ≥ 200 | < 0.1% |
| `GET /projects/:id/files` | 60 ms | 200 ms | 500 ms | ≥ 150 | < 0.1% |
| `POST /projects/:id/upload-url` | 30 ms | 100 ms | 250 ms | ≥ 200 | < 0.1% |
| `GET /projects/:id/graph` | 120 ms | 500 ms | 1.2 s | ≥ 60 | < 0.5% |
| `GET /projects/:id/graph/catalog/summary` | 60 ms | 200 ms | 500 ms | ≥ 100 | < 0.1% |
| `GET /projects/:id/graph/catalog` | 80 ms | 300 ms | 800 ms | ≥ 80 | < 0.5% |
| `GET /projects/:id/graph/insights` | 200 ms | 800 ms | 2 s | ≥ 40 | < 0.5% |
| `POST /projects/:id/graph/query` | 200 ms | 1 s | 3 s | ≥ 30 | < 1% |
| `POST /projects/:id/agent/sessions` | 150 ms | 500 ms | 1.5 s | ≥ 50 | < 0.5% |
| `GET /diagram-sets` | 40 ms | 150 ms | 400 ms | ≥ 150 | < 0.1% |
| `POST /render/plantuml` | 500 ms | 2 s | 5 s | ≥ 20 | < 1% |

**注**：上表是**目标 SLO**（设计期预期值），不是当前实测。首次跑完 nightly 后填实测列，差距大于 30% 的要进 issue 跟踪。**PR-gate 真实阈值由 §6 baseline 采集后反算填入 `scripts/perf/api/slo.yaml`（v1.1 实施 sprint W2 落地），在那之前 thresholds 仅作 observability 不卡 PR**。

### 5.2 资源占用上限

每个压测场景结束后采集（从 Prometheus query）：

| 资源 | 上限（单 API server 容器）| 报警阈值 |
|---|---|---|
| CPU 平均 | 2 core | > 80% 持续 1 分钟 |
| MEM RSS | 2 GiB | > 80% |
| Postgres conn | < 50（max_connections=200）| > 70% pool |
| Redis conn | < 100 | > 80% pool |
| Neo4j 活跃事务 | < 30 | > 50 |
| goroutines | < 5000 | > 10000 |

### 5.3 PR-gate 判定逻辑

> **门禁前置条件**：`scripts/perf/api/slo.yaml` 已由 §6 baseline 采集流程产出且入库到
> `benchmark_runs` 标记 `tags.baseline=true`；在此之前 k6 用
> `--no-fail-on-thresholds` 模式跑（仅 observability，不 fail PR）。

```
PASS  ⇔  http_req_failed rate < 1%
     ∧  每个 group 的 p95 < threshold（threshold = baseline_median_p95 × 1.3 ~ 1.5）
     ∧  cs_business_errors count < 10
     ∧  相对 baseline 中位数 p95 不退化 > 30%
```

任一条件 fail，k6 进程 exit code != 0，GH workflow fail，PR 卡住。

---

## 6. baseline 数据采集流程

首次接入 v1.1 时的一次性步骤：

| 步 | 命令 / 动作 | 输出 |
|---|---|---|
| 1 | 在 `main` 分支 HEAD checkout 一份干净 build | docker compose up 起干净 stack |
| 2 | `make seed` 装一次 demo 数据（gin / spring-boot demo） | DB / Neo4j / MinIO 数据 |
| 3 | 跑 `scripts/perf/api/full-suite.k6.js`（PROFILE=standard）连续 3 轮 | `runs/baseline-{1,2,3}.json` |
| 4 | `python3 scripts/perf/api/ingest.py --baseline runs/baseline-*.json` | 写入 `benchmark_runs` 表，标记 `tags.baseline=true` |
| 5 | 校验 §5.1 SLO 表与实测的偏差，差太大的开 issue | `docs/engineering/perf/baseline-2026-05-25.md`（人工归档） |
| 6 | **反算 PR-gate 阈值**：以实测中位数 × 1.3 ~ 1.5 buffer 写入 `scripts/perf/api/slo.yaml`；切换 k6 CI 命令从 `--no-fail-on-thresholds` 到 fail-on-regression 模式 | `scripts/perf/api/slo.yaml` + `.github/workflows/perf-api.yml` |
| 7 | 至此 §5.3 PR-gate 才真正开启；之前阶段所有 k6 跑只作 observability，CI status 始终为 success | — |

后续每次 nightly run 自动跟前 7 天的 baseline 中位数比，超阈值开 issue。

---

## 7. CI 集成范式

`.github/workflows/perf-pr.yml`（草案）：

```yaml
name: perf-pr
on:
  pull_request:
    paths:
      - 'pkg/api/**'
      - 'pkg/graph/**'
      - 'internal/db/**'
      - 'scripts/perf/**'

jobs:
  api-loadtest-smoke:
    runs-on: ubuntu-latest
    timeout-minutes: 6
    steps:
      - uses: actions/checkout@v4
      - name: Start stack
        run: docker compose -f deployments/docker-compose.yml up -d --wait
      - name: Seed demo data
        run: make seed
      - name: Install k6
        run: |
          sudo gpg -k
          sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
          echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
          sudo apt-get update && sudo apt-get install -y k6
      - name: Run smoke suite
        run: |
          k6 run -e BASE_URL=http://localhost:8080 \
                 -e PROFILE=smoke \
                 --out json=runs/smoke.json \
                 --tag git_sha=${{ github.sha }} \
                 scripts/perf/api/full-suite.k6.js
      - name: Compare to baseline
        run: python3 scripts/perf/api/ingest.py --compare runs/smoke.json
      - uses: actions/upload-artifact@v4
        with:
          name: k6-smoke-${{ github.sha }}
          path: runs/
          retention-days: 30
```

---

## 8. 风险与对策

| 风险 | 概率 | 对策 |
|---|---|---|
| GH runner 资源抖动让 PR-gate 假阳性 | 高 | thresholds 留 30% buffer；3 次重试；后续迁 self-hosted runner |
| docker compose stack 启动慢拖累 PR 时长 | 中 | 只起必需 service（不起 hocuspocus / plantuml / d2 / mermaid） |
| 测试用户 admin@codescalpel.local 被 rate limiter 干扰 | 中 | 改走专用 perf-test 账号 + middleware 白名单 |
| Redis 命中率改变导致 p95 抖动 | 中 | 每次跑前 `redis-cli flushdb`，统一冷起 |
| k6 oom on long profile（大 VU 数）| 低 | --no-thresholds + --no-summary 减内存；分多次跑 |

---

## 9. 未在 v1.1 范围

- WebSocket / SSE 长连接 throughput（Agent SSE / Hocuspocus）
- 真实 user behavior session（多页面浏览 + 思考时间分布）→ 等 RUM 数据接入后再做
- 分布式 k6（k6 Operator on K8s）→ 等部署进 K8s 后

---

## 10. 参考

- k6 docs: https://k6.io/docs/
- k6 thresholds: https://k6.io/docs/using-k6/thresholds/
- k6 scenarios: https://k6.io/docs/using-k6/scenarios/
- 现有路由：`pkg/api/router.go`、`pkg/api/graph/handler.go:632-700`
