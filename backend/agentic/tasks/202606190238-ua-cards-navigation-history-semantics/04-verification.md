# 04 部署与验证

## 文档信息

- Task ID: 202606190238-ua-cards-navigation-history-semantics
- 需求标题: Cards 视图导航与访问历史语义对齐 UA
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: 3000 live 前端

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 编译 | `npx tsc --noEmit` | 通过 | 首次并行 worker 中间态导致误报，隔离后重跑通过 |
| Lint | `npm run lint` | 通过 | 仅有仓库既有 warning |
| 构建/部署 | `scripts/deploy-frontend-cached.sh` | 通过 | 复用 frontend deps 缓存，重建并启动 `codescalpel-frontend` |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards 导航历史 | `npm test -- src/__tests__/codesets/ua-cards-navigation-history.test.ts` | 通过 | 8 tests |
| 相邻 Cards 交互 | `npm test -- src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx src/__tests__/codesets/ua-cards-detail-level.test.tsx src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx` | 通过 | 15 tests |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards 导航冒烟 | 打开 Cards、搜索 `Analyze`、搜索 `Context`、点击 history back | 通过 | 真实 3000 页面，`CONSOLE_ERRORS: 0` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 搜索 reveal | 进入正确层级并选中节点 | `Analyze` reveal 后进入 `Runtime analyzer > pkg/analyzer/golang` | 通过 |
| 节点 history back | 回到上一个访问节点 | 第二次 reveal 后 history 出现 1 条；点击后回到第一次 reveal 的包路径 | 通过 |
| 层级 back | package -> layer -> overview | 单测覆盖 `showLayerOverview` 不写入节点 history | 通过 |

## 5. 部署步骤记录

1. 运行导航单测和相邻 Cards 交互测试。
2. 运行 `npx tsc --noEmit` 和 `npm run lint`。
3. 用 `scripts/deploy-frontend-cached.sh` 部署到 3000。
4. 用 frontend-verify harness 打真实页面做搜索 reveal 和 history back 冒烟。

## 6. 实际验证结果

### 6.1 成功项

- 导航 history 的真实存储单位已从完整 context 调整为 node id。
- 纯层级跳转不再污染节点访问 history。
- 搜索 / reveal 可进入正确 layer/package，并在第二个节点访问时记录前一个节点。
- 3000 live 页面无 console error。

### 6.2 失败项

- 第一次 live 验证脚本使用了不存在的 `[data-testid="ua-cards-search-result"]` selector，失败于测试脚本而非产品页面。确认 `CardsSearchBar` 结果项使用 `role="option"` 后重跑通过。

### 6.3 无法验证项

- 无。

## 7. 验证证据

- 单测: `ua-cards-navigation-history.test.ts` 8 tests passed。
- 相邻测试: 3 files / 15 tests passed。
- 编译: `npx tsc --noEmit` passed。
- Lint: `npm run lint` passed，只有既有 warning。
- 部署: `codescalpel-frontend` rebuilt and started。
- Live 验证: `NAV_VERIFY` 输出显示 history 从 0 -> 1 -> 0，`CONSOLE_ERRORS: 0`。
- 截图: `/tmp/ua-cards-navigation-history-live.png`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是
- 是否存在阻塞: 否
