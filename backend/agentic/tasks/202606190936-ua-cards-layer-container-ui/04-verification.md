# 04 部署与验证

## 文档信息

- Task ID: 202606190936-ua-cards-layer-container-ui
- 需求标题: Cards 视图 layer container 可视化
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
| layer container 展示 | 进入 layer 后出现 container node | `containerCount=2` | 通过 |
| container 展开 | 点击 container 后 child package 出现 | `expandedCount=1`，package 节点从 9 增到 16 | 通过 |
| console error | 真实页面无 console error | `CONSOLE_ERRORS: 0` | 通过 |

## 5. 部署步骤记录

1. 执行 `scripts/deploy-frontend-cached.sh`。
2. 确认 `codescalpel-frontend` 重建并启动。
3. 用 `frontend-verify` 打真实 3000 页面冒烟。

## 6. 实际验证结果

### 6.1 成功项

- 单元测试和 Cards 回归测试通过。
- 本地前端构建通过。
- Docker live 前端部署通过。
- 真实浏览器进入 Cards layer 后能看到 container，点击后能展开。
- console error 为 0。

### 6.2 失败项

- 第一次 frontend-verify 临时脚本使用了 Node 环境不存在的 `CSS.escape`，脚本自身失败；改为浏览器 DOM 内部匹配后通过。

### 6.3 无法验证项

- 原因: 无。
- 风险: 无。
- 替代验证: 不适用。

## 7. 验证证据

- 日志: `CONSOLE_ERRORS: 0`。
- 截图: `/tmp/ua-cards-layer-container-collapsed.png`、`/tmp/ua-cards-layer-container-expanded.png`。
- 输出: overview `nodeCount=8`；layer `nodeCount=18 edgeCount=15 containerCount=2 packageLike=9`；expanded `nodeCount=25 edgeCount=29 containerCount=2 expandedCount=1 packageLike=16`。
- 链接: `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
