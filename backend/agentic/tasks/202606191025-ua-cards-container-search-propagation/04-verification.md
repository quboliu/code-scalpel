# 04 部署与验证

## 文档信息

- Task ID: 202606191025-ua-cards-container-search-propagation
- 需求标题: Cards container 搜索命中传播
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: live 前端 `http://192.168.67.3:3000`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端生产构建 | `npm run build` | 通过 | 仅有既有 lint warning |
| Docker 前端构建 | `scripts/deploy-frontend-cached.sh` | 通过 | 复用 deps cache，重建 `codescalpel-frontend` |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards container/search 聚焦测试 | `npm test -- ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx` | 通过，4 个文件 19 个用例 | 覆盖 collapsed/expanded 命中传播、child 映射、detail level |
| 前端全量测试 | `npm test` | 通过，70 个文件 313 个用例 | 首次发现 layer legend 既有失配，修复后全绿 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端容器健康 | `curl http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` | HTTP 200 | frontend 容器已启动 |
| 真实浏览器 Cards 搜索 | Puppeteer 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`，进入 `Shared Packages`，搜索 `routine` | 通过 | console error 为 0 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| collapsed container search hit | 搜索内部 file/symbol/package 后 container 高亮并显示命中数 | `Shared Packages` 有 2 个 collapsed container，搜索 `routine` 后 hitCounts 为 `[3, 0]` | 通过 |
| 搜索输入不自动展开 container | 搜索时 container 保持折叠 | 搜索后 expanded container 数量仍为 0 | 通过 |
| console 门禁 | 真实页面无 console error | `CONSOLE_ERRORS: 0` | 通过 |

## 5. 部署步骤记录

1. 本地执行 `npm test -- ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx`。
2. 本地执行 `npm test`。
3. 本地执行 `npm run build`。
4. 执行 `scripts/deploy-frontend-cached.sh` 重建并启动 `codescalpel-frontend`。
5. 执行 curl 和 Puppeteer frontend-verify 冒烟。

## 6. 实际验证结果

### 6.1 成功项

- collapsed container 能承接隐藏 child package 的命中。
- file/symbol 搜索结果能先投影到 package，再计入 container。
- expanded container 不重复在 container frame 上显示命中计数，命中由 child package 自己展示。
- 3000 已部署最新 frontend 镜像。

### 6.2 失败项

- 首次全量 `npm test` 失败于 `CardsLayerLegend` 既有行为失配：组件没有按测试期望将 active layer 置前，也没有限制最多 3 个 legend item。
- 已在本任务内修复并重跑全量测试通过。

### 6.3 无法验证项

- 无。

## 7. 验证证据

- 聚焦测试: 4 个文件 19 个用例通过。
- 全量测试: 70 个文件 313 个用例通过。
- 生产构建: `npm run build` 通过。
- live 部署: `codescalpel-frontend` 容器重建并启动。
- 浏览器截图: `/tmp/ua-cards-container-search-propagation.png`。
- 浏览器输出: `before.containers=2`、`after.hitCounts=[3,0]`、`after.expanded=0`、`CONSOLE_ERRORS=0`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 否。
