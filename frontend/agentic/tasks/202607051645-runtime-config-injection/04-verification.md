# 04 部署与验证

- **task-id**：202607051645-runtime-config-injection

## 构建与单元（worktree 实测）

| 项 | 结果 |
| --- | --- |
| `npm run lint` / `typecheck` / `test` / `build` | 全绿（107 test files / 533 tests） |
| 新增 runtime-config 三分支单测（window 有值/无值/SSR env） | 绿 |
| `grep -rn 'Admin123456\|DEFAULT_LOGIN' src/ Dockerfile* docker-compose.yml .env.example next.config.js` | 零命中 |
| `docker build`（node:22-alpine 三阶段 + entrypoint） | 成功 |

## 症状级验证（真实容器，R4 核心主张证明）

1. **同镜像双环境**：`cs-frontend-a4-test` 镜像以 `CS_API_URL=http://env-one.test:8080` 启动 → `/__cs-config.js` 输出 env-one；**同一镜像不重建**改 env 为 `http://env-two.test:9090` 重启 → 输出 env-two。「改后端地址必须重建镜像」的缺陷已根治；
2. `/__cs-config.js` 响应头 `Cache-Control: no-store`（headers() 规则生效，地址变更即时可见）；
3. 登录页 HTML `Admin123456` 零命中（源码 fallback / ARG / compose / .env.example 四链全断）；
4. 主栈部署与用户路径冒烟见 05 终态。

## Review 轨迹

- codex 按 03-design 五切片实施，自验全绿并诚实上报 `Dockerfile.cached` 越范围残留；
- Claude 逐行 review 修正 2 处：**F1**（compose 给 `CS_API_URL` 默认了 `host.docker.internal`——该值供浏览器消费，浏览器不可解析，属网络视角混淆，改回 `http://localhost:8080` 宿主可达地址并加注释区分 `CS_BACKEND_URL` 容器视角）；**F2**（`Dockerfile.cached` 对齐：node 22 + 去 ARG + entrypoint）；
- 本任务未派 subagent 二审：无安全敏感逻辑（runtime-config 21 行纯读取），风险集中在部署机制，已由「同镜像双环境」运行产物级验证覆盖——证据强度高于静态二审。
