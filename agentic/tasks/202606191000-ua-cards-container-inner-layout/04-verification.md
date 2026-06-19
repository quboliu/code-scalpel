# 04 部署与验证

## 文档信息

- Task ID: 202606191000-ua-cards-container-inner-layout
- 需求标题: Cards container 内部布局升级
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: 本机 Docker live 栈，前端 `http://192.168.67.3:3000`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端构建 | `npm run build` | 通过 | 存在历史 lint warning，无本轮新增错误 |
| 容器构建 | `scripts/deploy-frontend-cached.sh` | 通过 | 前端镜像重建并重启 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards container | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx` | 通过 | 3 个测试文件，15 个测试 |
| Cards 回归 | `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts` | 通过 | 7 个测试文件，30 个测试 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards 页面 | `curl -I http://localhost:3000/.../graph?view=cards` | 通过 | HTTP 200 |
| Docker 服务 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 通过 | frontend Up，server healthy |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| expanded container 内部布局 | child package 位于 container 内 | expanded container 内部 7 个 child package 全部在 container DOM bounds 内 | 通过 |
| console error | 真实页面无 console error | `CONSOLE_ERRORS: 0` | 通过 |

## 5. 部署步骤记录

1. 执行 `scripts/deploy-frontend-cached.sh`。
2. 确认 `codescalpel-frontend` 重建并启动。
3. 用 `frontend-verify` 打真实 3000 页面冒烟并测量 DOM 几何。

## 6. 实际验证结果

### 6.1 成功项

- 单元测试和 Cards 回归测试通过。
- 本地前端构建通过。
- Docker live 前端部署通过。
- 真实浏览器进入 Shared Packages layer 后点击 container，可见 child package 全部落入 expanded container 内部。
- console error 为 0。

### 6.2 失败项

- 无。

### 6.3 无法验证项

- 原因: 无。
- 风险: 无。
- 替代验证: 不适用。

## 7. 验证证据

- 日志: `CONSOLE_ERRORS: 0`。
- 截图: `/tmp/ua-cards-container-inner-layout.png`。
- 输出: 展开前 `nodeCount=18 edgeCount=15 containerCount=2 expandedCount=0`；展开后 `nodeCount=25 edgeCount=29 containerCount=2 expandedCount=1 packageLike=16 insideChildCount=7`。
- 几何证据: expanded container DOM rect `{x:453,y:396,w:451,h:163}`，7 个 expanded child package 的 DOM rect 全部 `inside=true`。
- 链接: `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
