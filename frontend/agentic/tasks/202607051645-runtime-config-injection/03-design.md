# 03 方案设计

- **task-id**：202607051645-runtime-config-injection
- **分工**：spec Claude 制定，实施派 codex，Claude 逐行 review，sonnet subagent 二审，部署冒烟 Claude 执行。

## 候选对比

| 方案 | 评估 |
| --- | --- |
| **A 运行时配置脚本（选定）**：entrypoint 生成 `public/__cs-config.js` 写 `window.__CS_RUNTIME_CONFIG__`，前端读取 | 改造集中（基址解析本就单点收口）；镜像通用；保留浏览器直连（A5 CORS 白名单配套）；SSE/WS 不经额外代理层 |
| B 同源反代（Next 全量代理 /api） | 彻底消灭 CORS 与基址问题，但引入代理层的 SSE/流式/超时复杂度与双跳时延；`/api/cs` 雏形走 httpOnly cookie 与现行 Bearer 模型冲突；留 Phase 2 |
| C next.config rewrites 运行时 env | standalone 模式 next.config 在构建期被固化，rewrites destination 无法真运行时化——不可行 |

## 实施切片

**切片 1：runtime-config 模块（新增 `src/lib/runtime-config.ts`）**
```ts
export interface CsRuntimeConfig { apiUrl?: string; hocuspocusUrl?: string }
declare global { interface Window { __CS_RUNTIME_CONFIG__?: CsRuntimeConfig } }
export function getRuntimeConfig(): CsRuntimeConfig
// 浏览器：window.__CS_RUNTIME_CONFIG__ ?? {}；SSR：从 process.env.CS_API_URL / CS_HOCUSPOCUS_URL 读（运行时 env，不内联）
```
单测：window 有值 / 无值 / SSR 分支。

**切片 2：消费点改造**
- `api.ts`：删 `RAW_API_BASE` 与 loopback 改写逻辑；`resolveApiBase()` 保留导出名，实现改为 `normalizeApiBase(getRuntimeConfig().apiUrl ?? 'http://localhost:8080')`（函数内每次读取，允许注入后变化）；`normalizeApiBase` 与既有行为不变（append /api/v1）；
- `use-space-collab.ts`：`getRuntimeConfig().hocuspocusUrl ?? 'ws://localhost:1234'`；
- `next.config.js`：删 env 块；新增 `headers()` 规则——`/__cs-config.js` 下发 `Cache-Control: no-store`；
- `src/app/layout.tsx`：`<head>` 内加原生 `<script src="/__cs-config.js"></script>`（同步脚本，保证先于任何 chunk 执行）。

**切片 3：登录页去口令**
- `login/page.tsx`：删 `defaultEmail/defaultPassword` 两常量与 autofill 初值（改空串）；demoHint 文案保留；
- 全链清理：Dockerfile ARG/ENV ×4、compose build args ×4、`.env.example` 两行口令行删除。

**切片 4：镜像与 entrypoint**
- `public/__cs-config.js` 入库默认版（`window.__CS_RUNTIME_CONFIG__={};` + 注释说明容器会覆盖）；
- 新增 `docker-entrypoint.sh`：由 `CS_API_URL` / `CS_HOCUSPOCUS_URL`（可缺省）生成 `/app/public/__cs-config.js`（值须 JSON 转义），然后 `exec node server.js`；
- `Dockerfile`：三处 FROM → `node:22-alpine`；删四个 ARG/ENV；runner 段 COPY entrypoint + `ENTRYPOINT ["./docker-entrypoint.sh"]`；核实 runner USER 对 public 目录的写权限（如有 USER node/nextjs 则 chown public）；
- `docker-compose.yml`：build.args 删除；services.frontend.environment 增 `CS_API_URL=${CS_API_URL:-http://host.docker.internal:8080}`、`CS_HOCUSPOCUS_URL=${CS_HOCUSPOCUS_URL:-ws://localhost:1234}`（默认值与现行为对齐）。

**切片 5：冒烟脚本核查**
- grep `scripts/` 与 `src` 对 DEFAULT_LOGIN 的隐性依赖，如 puppeteer 冒烟依赖 autofill 则改显式凭证参数。

## 兼容性与回滚

- `resolveApiBase()` 导出名不变，api.ts 外部零改动；旧部署（不带 entrypoint env）回退 localhost 默认，与现状等价；
- 回滚：revert 单 commit + 重建镜像；无数据变更。

## P 级附加

- 风险：① config.js 缓存延迟（no-store 治）；② entrypoint 写文件权限（实施时核实 + docker build 实测）；③ node 22 原生依赖（docker build + 容器内 smoke 实测）；④ autofill 移除影响冒烟脚本（切片 5 排查）；
- 灰度：单机 dev 直接切换；生产化后镜像 tag 可并行保留旧版；
- 监控：部署后浏览器 Network 面板确认 `__cs-config.js` 200 + no-store；登录/列表两条用户路径冒烟；
- 回滚：见上，单 commit。

## 验证方案

1. `npm run lint && npm run typecheck && npm run test`（含新增 runtime-config 单测）+ `npm run build`；
2. `docker build` 成功（node 22）；
3. **镜像通用性症状级证明**：同一镜像两次启动（不同 CS_API_URL），curl 容器 `/__cs-config.js` 断言值不同且响应头 no-store；
4. 主栈部署后浏览器路径：登录页无预填口令、手输可登录、codesets 列表加载正常。
