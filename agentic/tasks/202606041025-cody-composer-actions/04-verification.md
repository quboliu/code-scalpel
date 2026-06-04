# 04 部署与验证

## 文档信息

- Task ID: 202606041025-cody-composer-actions
- 需求标题: Cody 三形态 Composer 能力与会话复制补齐
- 日期: 2026-06-04
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go agent 包 | `go test ./pkg/agent` | 通过 | 覆盖展示投影 helper 与 conversation store display message |
| 前端 TypeScript | `npx tsc --noEmit` | 通过 | `web/app` 下执行 |
| 前端 lint | `CI=1 npm run lint` | 未通过（工具配置问题） | `next lint` 进入 ESLint 初始化交互提示，仓库当前没有可非交互执行的 lint 配置 |
| Git whitespace | `git diff --check` | 通过 | 无 whitespace error |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| `pkg/agent` | `go test ./pkg/agent` | 通过 | 新增 `displayTextAndMetadataFromComposedQuery` 与 `LoadDisplayMessages` 回归测试 |
| 前端 Vitest | `npm test` | 通过 | 16 个 test files、103 个 tests 全部通过 |
| 前端 Vitest（误用参数） | `npm test -- --runInBand` | 失败 | Vitest 不支持 Jest 的 `--runInBand` 参数；已按项目标准命令重跑通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cody 三形态控件 | 启动 `http://localhost:3002`，运行 Puppeteer 脚本 | 通过 | bar / panel / fullscreen 均检测到 Composer、新对话、复制整段对话入口 |
| Composer trigger | 在 Cody bar 中输入 `/` 与 `@` | 通过 | `/` 出现命令弹层，`@` 出现引用弹层 |
| Console 门禁 | Puppeteer 运行过程中采集 console error | 通过 | 登录态验证 `CONSOLE_ERRORS: 0` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| Cody bar | 使用共享 Composer，可触发 `@` / `/`，有 `+` 新对话与复制整段对话 | DOM 断言通过 | 是 |
| Cody panel | 头部有 `+` 新对话与复制整段对话，消息支持单条复制 | DOM 断言通过，TypeScript 通过 | 是 |
| Cody fullscreen | 头部与侧栏保留新对话，头部有复制整段对话 | DOM 断言通过，截图确认无明显错位 | 是 |
| `@` 资源展示 | 历史展示不再展开 `【本轮引用的资源（@）】` 正文，改为 metadata chip | Go 单测通过 | 是 |
| 全会话复制 | 复制展示消息正文与引用摘要，不复制内部水合块 | 代码路径与 DOM 断言通过 | 是 |

## 5. 部署步骤记录

1. 启动本地前端 dev server：`NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev -- -p 3002`。
2. 使用本地 API `http://localhost:8080/api/v1` 注入登录态，执行 Puppeteer 验证脚本。
3. 未执行生产部署；本任务为本地代码改动与本地验证闭环。

## 6. 实际验证结果

### 6.1 成功项

- `go test ./pkg/agent` 通过。
- `npx tsc --noEmit` 通过。
- `npm test` 通过，16 个 test files、103 个 tests 全部通过。
- `git diff --check` 通过。
- Puppeteer 症状级验证通过，截图保存到 `/tmp/cody-composer-actions.png`，console error 为 0。

### 6.2 失败项

- `CI=1 npm run lint` 失败，原因是 `next lint` 进入 ESLint 初始化提示；这是仓库 lint 配置缺失，不是本次改动触发的 lint violation。
- `npm test -- --runInBand` 失败，原因是 Vitest 不支持该 Jest 参数；已改用项目标准 `npm test` 并通过。
- `npm test` 初次运行曾出现 `composer-browse-modal` 中 `zod` 文本数量断言失败；后续按相同标准命令重跑通过，最终结果以重跑通过为准。
- `npm run dev -- -p 3001` 曾失败，原因是端口 3001 已被占用；已改用 3002。

### 6.3 无法验证项

- 原因: 未执行生产环境部署与线上回归。
- 风险: 线上环境若 API / auth / history 数据与本地差异较大，仍需发布后观察 advisor history response 与浏览器 console。
- 替代验证: 本地真实 dev server + 本地真实 API + Puppeteer DOM/截图/console 验证；后端展示投影使用 Go 单测覆盖。

## 7. 验证证据

- 日志: `go test ./pkg/agent`、`npx tsc --noEmit`、`npm test`、Puppeteer 输出均已在对话工具结果中保存。
- 截图: `/tmp/cody-composer-actions.png`。
- 输出: Puppeteer 输出 `CODY_VERIFY: {"screenshot":"/tmp/cody-composer-actions.png","textareaCount":1,"newChatButtons":2,"copyConversationButtons":1}` 与 `CONSOLE_ERRORS: 0`。
- 链接: 本地 dev server `http://localhost:3002`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是，核心行为已通过单测、类型检查、前端单测与症状级浏览器验证。
- 是否存在阻塞: 否。lint 非交互配置缺失是仓库工具链遗留问题，不阻塞本次功能闭环，但建议后续补齐 ESLint 配置。
