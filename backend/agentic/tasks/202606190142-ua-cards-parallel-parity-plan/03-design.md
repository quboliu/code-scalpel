# 设计方案

## 总体策略

采用“主线协调 + 多 worktree 并行 + 分批合并验证”的方式推进。

主线只承担三件事：

- 维护 UA 对标清单和任务边界。
- 接收子代理已经提交的独立切片。
- 合并后执行测试、构建、部署和症状级验证。

子代理只做低耦合垂直切片，每个 worktree 必须限制修改范围，并在自己的任务目录中完成需求、现状、设计、验证和交付文档。

## 并行任务切分原则

- 优先切“组件叶子节点”：例如 onboarding overlay、ProjectOverview panel、NodeInfo panel。
- 避免多个任务同时修改中枢文件：例如 `CardsGraphView.tsx`、`CardsSidebar.tsx`、`CardsGraphCanvas.tsx`。
- 如果确实需要修改中枢文件，必须把改动压缩成小 adapter 或 props 接线，不在中枢文件里堆业务逻辑。
- 每个任务必须有可单独验证的用户症状。

## 当前已派发的并行任务

| 子代理 | 分支 | 任务边界 | 预期产物 |
| --- | --- | --- | --- |
| Archimedes | `fix/ua-cards-onboarding-dismiss-parity` | Onboarding overlay、hook、locales、测试 | 对齐 UA onboarding 关闭、已读、持久化行为 |
| Harvey | `feat/ua-cards-nodeinfo-parity-slice` | NodeInfo 相关 panel、关系说明、导航历史小切片 | 对齐 UA NodeInfo 的一个垂直细节切片 |
| Dirac | `feat/ua-cards-project-overview-parity` | ProjectOverview panel、locales、测试 | 对齐 UA ProjectOverview 的一个独立切片 |

## 合并顺序

1. 优先合并文件边界最窄、测试最完整、冲突最少的切片。
2. 每次只合并一个子代理分支。
3. 合并后立即运行对应单测、`npm run lint`、`npx tsc --noEmit`、`npm run build`。
4. 前端变更必须部署到 3000，并用真实页面做症状级验证。
5. 一个切片验证通过并 push 后，才处理下一个切片。

## 验证门槛

- 单测覆盖新增逻辑。
- TypeScript 无新增错误。
- lint 无新增错误。
- build 成功。
- 真实页面验证至少覆盖：
  - Cards 视图能打开。
  - 相关交互可见且行为符合预期。
  - console 无新增 error。

## 回滚策略

- 每个切片保持独立 commit。
- 若合并后发现问题，优先 revert 该切片 commit。
- 若只在部署后发现问题，先回退前端部署到上一版，再在 main 上 revert。

## 后续可继续并行的候选任务

- `feat/ua-cards-drill-history-parity`：drill-in/back/history trail 完整对齐。
- `feat/ua-cards-domain-knowledge-parity`：domain/knowledge view 深化。
- `feat/ua-cards-visual-motion-parity`：hover/focus/spacing/edge 视觉对齐。
- `test/ua-cards-parity-e2e-gate`：建立 UA parity 端到端门禁。
