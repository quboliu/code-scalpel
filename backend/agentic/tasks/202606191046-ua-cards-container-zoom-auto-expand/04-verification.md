# 04 部署与验证

## 文档信息

- Task ID: 202606191046-ua-cards-container-zoom-auto-expand
- 需求标题: Cards container 缩放自动展开
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: live 前端 `http://192.168.67.3:3000`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端生产构建 | `npm run build` | 通过 | 首次因 `for...of Set` target 兼容失败，改为 `Array.from(autoExpanded)` 后通过；仅有既有 lint warning |
| Docker 前端构建 | `scripts/deploy-frontend-cached.sh` | 通过 | 复用 deps cache，重建 `codescalpel-frontend` |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards container viewport 聚焦测试 | `npm test -- ua-cards-container-viewport.test.ts ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts` | 通过，3 个文件 11 个用例 | 覆盖 viewport 几何、搜索传播、layer container |
| 前端全量测试 | `npm test` | 通过，71 个文件 316 个用例 | zoom 任务改动后全绿 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 真实浏览器 zoom auto-expand | 打开 Cards，进入 `Shared Packages`，点击 React Flow zoom-in 控件 8 次，再点击 zoom-out 控件 14 次 | 通过 | console error 为 0 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| zoom > 1.0 | 视口内 container 自动展开 | `before.expanded=0`，`zoomedIn.expanded=2` | 通过 |
| zoom < 0.6 | auto-expanded container 收起 | `zoomedOut.expanded=0` | 通过 |
| 控件缩放 | React Flow 控件按钮也能触发 auto-expand | 修复后 `scale=1.44577` 时两个容器展开 | 通过 |
| console 门禁 | 真实页面无 console error | `CONSOLE_ERRORS: 0` | 通过 |

## 5. 部署步骤记录

1. 执行聚焦测试。
2. 执行前端全量测试。
3. 执行 `npm run build`，发现并修复 `Set` 迭代 target 兼容问题。
4. 执行 `scripts/deploy-frontend-cached.sh` 部署到 3000。
5. 执行 Puppeteer frontend-verify，第一次发现程序化 zoom event 为 `null` 时未触发 auto-expand。
6. 修复为基于上一帧 zoom 初始化和阈值判断，不再依赖 event 非空。
7. 重新测试、构建、部署、浏览器验证通过。

## 6. 实际验证结果

### 6.1 成功项

- `CardsGraphCanvas` 已把 flow wrap bounds 传给 viewport move callback。
- `cardsContainerViewport.ts` 能计算当前视口内 container。
- layer overview 中 zoom > 1.0 自动展开视口内 container。
- zoom < 0.6 收起本轮 auto-expanded container。
- React Flow 控件按钮触发的程序化 zoom 也被覆盖。

### 6.2 失败项

- 首次浏览器验证失败：zoom 控件触发的 `onMove` 事件参数可能为 `null`，原实现只在 `event !== null` 时处理 container zoom。
- 修复方式：新增 `previousContainerZoomRef`，任何 viewport move 都进入 container zoom handler；第一帧仅初始化，后续按 zoom 阈值处理。

### 6.3 无法验证项

- 手动展开保留未单独用浏览器脚本验证。
- 替代验证: 状态机代码区分 auto-expanded/manual-collapsed；后续 Stage layout 任务可补组件级测试。

## 7. 验证证据

- 聚焦测试: 3 个文件 11 个用例通过。
- 全量测试: 71 个文件 316 个用例通过。
- 生产构建: `npm run build` 通过。
- live 部署: `codescalpel-frontend` 容器重建并启动。
- 浏览器截图: `/tmp/ua-cards-container-zoom-auto-expand.png`。
- 浏览器输出:
  - `before.expanded=0`
  - `zoomedIn.expanded=2`
  - `zoomedOut.expanded=0`
  - `CONSOLE_ERRORS=0`

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 否。
