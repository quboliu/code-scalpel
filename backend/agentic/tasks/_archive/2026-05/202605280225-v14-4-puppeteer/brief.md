# v1.4 #4: puppeteer 自动化截图归档

> v1.3.0 release 时 chromium headless 试做截图失败（auth 跨 origin 复杂），只 land 了一张登录页 PNG。
> v1.4 #4 用 puppeteer 自动化：登录 → 遍历 7 默认样例 → 每个开 /graph 视图截图 → 存归档目录。
> 每次 release 跑一遍，PNG 入 git。

---

## 0. Why

`docs/release/v1.3.0-validation.md §5.3` 已记录此限制。补这个让 release
工程纪律完整：每次发版都有 7 个样例图谱的"真实视觉证据"，不只是数字。

---

## 1. 目标产出

- `scripts/snapshot-samples.sh` —— 一键脚本（npm install puppeteer 一次，启动 ts/js 脚本）
- `scripts/snapshot-samples.mjs` —— Node.js / puppeteer 实施脚本
- 每次跑产出 7 个 PNG（每默认样例一张）到 `docs/release/v<version>-screenshots/`：
  - `01-go-prometheus-graph.png`
  - `02-java-spring-core-graph.png`
  - `03-rust-tokio-graph.png`
  - `04-c-redis-graph.png`
  - `05-cpp-leveldb-graph.png`
  - `06-python-fastapi-graph.png`
  - `07-ts-zod-graph.png`

外加：
- `00-projects-list.png` —— 项目列表页（确认所有 7 个都列出）

---

## 2. 实施细节

### Login 流程

frontend 用 localStorage 存 token：

```js
await page.goto('http://localhost:3000/login')
await page.type('input[type="email"]', 'admin@codescalpel.local')
await page.type('input[type="password"]', 'Admin123456!')
await page.click('button:has-text("Access Dashboard")')
await page.waitForNavigation()
```

或直接 API 拿 token + 注入 localStorage（更快）：

```js
const res = await fetch('http://localhost:8080/api/v1/auth/login', { ... })
const { token } = await res.json()
await page.goto('http://localhost:3000')
await page.evaluate(t => localStorage.setItem('codescalpel_token', t), token)
```

注意：实际 localStorage key 要先验证。

### 图谱页 URL

按现有 routes：`/codesets/<projectId>/graph`（看 `web/app/src/app/(dashboard)/codesets/[id]/graph/`）。

### 截图

```js
await page.setViewport({ width: 1920, height: 1080 })
await page.waitForSelector('.react-flow', { timeout: 30000 })  // 图谱渲染好
await new Promise(r => setTimeout(r, 3000))  // 给布局一点时间
await page.screenshot({ path: `${OUT_DIR}/01-go-prometheus-graph.png`, fullPage: false })
```

### 7 样例 ProjectName → screenshot map

按现有 EnsureXxxDemoCodeset 落地的 project name：

```
"prometheus (default sample)"   → 01-go-prometheus
"spring-core (default sample)"  → 02-java-spring-core
"tokio (default sample)"        → 03-rust-tokio
"redis (default sample)"        → 04-c-redis
"leveldb (default sample)"      → 05-cpp-leveldb
"fastapi (default sample)"      → 06-python-fastapi
"zod (default sample)"          → 07-ts-zod
```

通过 `/api/v1/projects` 拿 ID。

---

## 3. 包依赖

`scripts/package.json`（新加，独立于主 web app）：

```json
{
  "name": "code-scalpel-screenshots",
  "private": true,
  "type": "module",
  "dependencies": {
    "puppeteer": "^23"
  }
}
```

`scripts/snapshot-samples.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d node_modules/puppeteer ]; then
    npm install --no-save puppeteer
fi
node snapshot-samples.mjs "$@"
```

---

## 4. 验证标准

1. `bash scripts/snapshot-samples.sh` 跑通
2. `docs/release/v1.3.1-screenshots/` 目录下 8 个 PNG（1 list + 7 graphs）
3. 每张 PNG 文件 > 30KB（非空白页）
4. spot-check 1-2 张图谱页面真的渲染了节点（不是 loading spinner）

---

## 5. 约束

- **不动 frontend / worker / docker**：只新增 scripts/ + screenshots/
- **不动 docker-compose**：脚本假设 stack 已经跑起来（http://localhost:3000 / 8080 都可达）
- **commit 中文**
- **不要 git commit**

---

## 6. 完成后

- 写 01-05 + commands.md
- 在 `docs/release/v1.3.1-screenshots/` 留 8 个 PNG
