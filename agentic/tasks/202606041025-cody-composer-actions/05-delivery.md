# 05 交付总结与闭环

## 文档信息

- Task ID: 202606041025-cody-composer-actions
- 需求标题: Cody 三形态 Composer 能力与会话复制补齐
- 日期: 2026-06-04
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- Cody bar 从纯 `input` 改为共享 `Composer` 的 compact 变体，接入 `@` 引用与 `/` 命令能力。
- Cody bar / panel / fullscreen 都新增 `+` 新对话入口与复制整段对话入口。
- panel / fullscreen 的消息复制能力统一，assistant 单条消息继续支持复制。
- `@` 引用资源的水合正文不再直接在历史对话中展开展示；展示层剥离内部上下文，只显示用户原问题与紧凑引用 chip。
- 乐观消息与历史消息都支持 reference metadata chip，复制全会话时保留引用摘要但不复制内部水合块。

### 2. 为什么这么改

- Cody 是全局 agent，三种形态应共享同一套 Composer 语义，避免 bar 形成第二套残缺输入逻辑。
- LLM 历史仍需要完整水合上下文，因此不能从存储层删除引用正文；更稳妥的做法是在展示投影层清理。
- 新对话与整段复制是会话级动作，用户在 bar / panel / fullscreen 任一形态下都应能直接触达。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/agent/references.go` | 修改 | 新增 composed query 展示投影解析，提取用户问题、引用摘要和命令摘要 |
| `pkg/agent/conversation_store.go` | 修改 | `LoadDisplayMessages` 对 user message 应用展示投影与 metadata |
| `pkg/agent/references_test.go` | 修改 | 增加 composed query 展示剥离单测 |
| `pkg/agent/conversation_store_test.go` | 修改 | 增加历史展示不展开 `@` 资源正文的回归测试 |
| `web/app/src/components/composer/Composer.tsx` | 修改 | 增加 `compact` 变体、`autoFocus` 与 `className` 扩展 |
| `web/app/src/components/cody/Cody.tsx` | 修改 | bar 接入 Composer，三形态补齐新对话/整段复制，复制 transcript 支持引用摘要 |
| `web/app/src/components/advisor/chat-message.tsx` | 修改 | 用户消息显示引用 chip，assistant 消息支持传入复制动作 |
| `web/app/src/components/advisor/message-metadata.tsx` | 新增 | 解析 advisor display metadata 并渲染引用 chip |
| `web/app/src/stores/useAdvisorStore.ts` | 修改 | 乐观 user message 写入展示 metadata |
| `web/app/src/lib/i18n.tsx` | 修改 | 新增整段复制相关中英文文案 |
| `agentic/tasks/202606041025-cody-composer-actions/cody-frontend-verify.cjs` | 新增 | Cody 三形态 Puppeteer 症状级验证脚本 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。
- 详情: 无。

#### 4.2 接口变更

- 是否有: 加法式展示 metadata。
- 详情: advisor history message metadata 可携带引用摘要。

#### 4.3 数据变更

- 是否有: 否。
- 详情: 不改 schema，不迁移数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 是，按 `03-design.md` 执行。

#### 5.2 回滚方式

- 回退本任务 commit 并重新构建。

### 6. 已知限制

- `CI=1 npm run lint` 仍会进入 Next ESLint 初始化提示，仓库暂缺可非交互执行的 lint 配置。
- 本次没有做生产部署，只完成本地真实 API + 本地 dev server 验证。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| Cody bar 接入 `@` / `/` | 完成 | bar 使用共享 `Composer` compact 变体，Puppeteer 验证 `@` 与 `/` 弹层 |
| 三形态新增 `+` 新对话 | 完成 | bar / panel / fullscreen 均有新对话入口 |
| 三形态新增复制整段对话 | 完成 | bar / panel / fullscreen 均有复制整段对话入口 |
| 单条复制能力一致化 | 完成 | panel 的 `ChatMessage` 与 fullscreen assistant 分支都保留单条复制 |
| `@` 资源不展开正文 | 完成 | 后端展示投影剥离水合块，前端以 chip 展示引用摘要 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `go test ./pkg/agent` 通过 |
| AC-2 | 满足 | `npx tsc --noEmit` 通过 |
| AC-3 | 满足 | `npm test` 通过，16 个 test files、103 个 tests |
| AC-4 | 满足 | Puppeteer 验证 `CODY_VERIFY` 通过，`CONSOLE_ERRORS: 0` |
| AC-5 | 满足 | 截图 `/tmp/cody-composer-actions.png` 确认 fullscreen 控件与布局 |

### 9. 验证证据汇总

- `go test ./pkg/agent`: 通过。
- `npx tsc --noEmit`: 通过。
- `npm test`: 通过，16 个 test files、103 个 tests。
- `git diff --check`: 通过。
- `CS_BASE_URL=http://localhost:3002 ... node agentic/tasks/202606041025-cody-composer-actions/cody-frontend-verify.cjs`: 通过，`CONSOLE_ERRORS: 0`。
- 截图: `/tmp/cody-composer-actions.png`。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| `next lint` 进入 ESLint 初始化提示 | 不能以 `npm run lint` 做非交互门禁 | 否 | 后续单独补齐 ESLint 配置或替换 lint 脚本 |
| 未做生产部署验证 | 线上仍需发布后观察 | 否 | 发布后看浏览器 console 与 advisor history response |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 按常规前后端发布流程发布；发布后重点抽查 Cody bar / panel / fullscreen 和历史消息展示。
- 灰度建议: 常规前端/后端发布即可。
- 监控观察点: advisor history response、浏览器 console。

### 12. 后续待办

- 单独处理仓库 ESLint 非交互配置。
- 后续可考虑给 Cody 复制整段对话增加 toast，而不是只通过按钮图标状态反馈。

### 13. 最终结论

- 本次任务是否闭环: 已闭环。
- 如未闭环，阻塞点: 无。
