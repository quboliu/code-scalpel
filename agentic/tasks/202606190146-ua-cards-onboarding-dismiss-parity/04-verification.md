# 04 验证记录

## 文档信息

- Task ID: 202606190146-ua-cards-onboarding-dismiss-parity
- 需求标题: 对齐 Cards 视图 onboarding / guided overlay 的 UA 关闭持久化行为
- 日期: 2026-06-19
- 负责人: Codex

## 1. 验证计划

- 目标 Vitest: 覆盖首次自动展示、关闭持久、步骤持久、手动重开、localStorage 异常降级。
- TypeScript: 对 web app 执行 noEmit 检查。
- Lint: 如仓库 lint 命令可用，执行必要 lint；如命令缺失或环境限制，记录原因。
- 症状级验证: 用真实浏览器打开 Cards 页面，确认关闭 overlay 后刷新不再遮挡，且 console 无新增错误。

## 2. 实际验证结果

- 主线接收前复核:
  - `git rebase main` 成功，已同步到最新 main，无冲突。
  - worktree 内没有依赖时，`npm test -- src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx` 首次失败，原因为 `vitest: not found`。随后临时软链主工作区 `web/app/node_modules` 到本 worktree，仅用于验证，验证后已移除。
  - rebase 后目标测试通过：1 个文件，6 个用例通过。
  - rebase 后 `npm run lint` 通过，仅有仓库既有 warning。
  - rebase 后 `npx tsc --noEmit` 通过。
  - rebase 后 `git diff --check` 通过。
  - rebase 后 `npm run build` 通过，仅有仓库既有 warning。
- 合并主线后复验:
  - `npm test -- src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx` 通过，1 个测试文件、6 个测试通过。
  - `npm run lint` 成功退出，仅有仓库既有 warning。
  - `npx tsc --noEmit` 成功。
  - `npm run build` 成功，仅有仓库既有 warning。
- 部署验证:
  - `scripts/deploy-frontend-cached.sh` 成功，前端容器 `codescalpel-frontend` 已重新创建并启动，部署到 `http://192.168.67.3:3000`。
  - 使用 `frontend-verify` harness 打真实 3000 页面，清空 `ua-cards-onboarding-dismissed` 与 `ua-cards-onboarding-step` 后进入 Cards 页面，首次 overlay 可见，几何为 `{w:1500,h:920,x:0,y:0}`。
  - 点击“下一步”后 `ua-cards-onboarding-step` 写入 `1`；点击关闭后 `ua-cards-onboarding-dismissed` 写入 `1`，当前页面 overlay 数量为 `0`。
  - 刷新同一路由后 overlay 数量仍为 `0`。
  - 从 HelpOverlay 的 `ua-cards-help-start-tour` 入口手动重开后，onboarding overlay 数量为 `1`，并恢复第 2 步“搜索会导航到真实节点”。
  - console error 为 0，截图保存到 `/tmp/ua-cards-onboarding-live.png`。
  - 验证过程说明：第一次 live 脚本用文本全局匹配“开始导览”，误点到页面内其他同名按钮，导致手动重开断言失败；改用 HelpOverlay 专属 test id 后通过，因此不判定为产品缺陷。
- 目标测试红灯:
  - `npm test -- src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx` 初次因 worktree 缺少 `node_modules` 无法启动 Vitest。
  - 复用主工作区 Vitest 二进制仍因 worktree 缺少依赖解析失败。
  - 在 worktree 内创建临时 `web/app/node_modules` symlink 后，目标测试进入真实红灯：6 个用例失败，暴露 hook 无步骤状态、overlay 无受控步骤/关闭按钮/统一关闭路径。
- 目标测试绿灯:
  - 修复后第一次运行剩 1 个失败，原因是按钮直接绑定 `onDismiss` 时 React click event 被传入回调。
  - 收紧为无参数 lambda 后，`ua-cards-onboarding-dismiss-parity.test.tsx` 通过：1 个文件，6 个用例全部通过。
- TypeScript:
  - `npx tsc --noEmit` 通过。
- Lint:
  - `npm run lint` 通过；输出为仓库既有 warning，未出现本次 onboarding 文件的新错误。
- 症状级浏览器验证:
  - 本地 Next dev server: `http://localhost:3301`，连接本机 API `http://localhost:8080/api/v1`。
  - 验证项目: `971fb8c1-fad7-4a8a-b181-33132db7f064`。
  - 首次清空 onboarding localStorage 后进入 `/codesets/<id>/graph?view=cards`，overlay 几何为 `{w:1500,h:920,x:0,y:0}`，可见。
  - 点击“下一步”后 `ua-cards-onboarding-step` 写入 `1`。
  - 点击关闭后 `ua-cards-onboarding-dismissed` 写入 `1`，当前页面 overlay 数量为 `0`。
  - 刷新同一路由后 overlay 数量仍为 `0`，Cards 页面不再被遮挡。
  - 已 dismissed 状态下点击帮助图标，help overlay 数量为 `1`；点击帮助面板启动导览后 onboarding overlay 再次可见，并恢复到已保存第 2 步，标题为“搜索会导航到真实节点”。
  - 两轮浏览器验证 `CONSOLE_ERRORS: 0`。
- 截图:
  - `/tmp/ua-cards-onboarding-initial.png`
  - `/tmp/ua-cards-onboarding-after-reload.png`
  - `/tmp/ua-cards-onboarding-manual-reopen.png`

## 3. 未执行项

- 无。已完成主线合并、推送、3000 部署和 live 症状级验证。

## 4. 验证结论

通过。自动展示、关闭持久、步骤持久、刷新不遮挡、帮助入口手动重开和 console error 门禁均已验证。
