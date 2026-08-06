# 04 部署与验证

## 文档信息

- Task ID: 202606181606-ua-cards-chat-context
- 需求标题: Cards 搜索补齐 UA Chat context 复制
- 日期: 2026-06-18
- 执行人: Codex
- 部署环境: 本地 Docker 3000

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | 通过 | 无输出 |
| Lint | `npm run lint` | 通过 | 仅既有 warning |
| 生产构建 | `npm run build` | 通过 | 仅既有 warning |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards Chat context / Search | `npm run test -- ua-cards-chat-context.test.ts ua-cards-search-mode.test.ts` | 通过 | 2 个测试文件，6 个测试通过；首次因 Markdown 过度转义失败，已修复 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端部署 | `scripts/deploy-frontend-cached.sh` | 通过 | 复用 deps image，未执行 `npm ci` |
| HTTP 可达 | `curl -I .../graph?view=cards` | 通过 | HTTP 200 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 搜索复制查询上下文 | 输入 `assembler` 后出现复制按钮，点击后显示已复制 | 真实 Chromium 中 aria-label 变为“已复制”，console error 0 | 是 |
| 搜索 UI 稳定 | 增加按钮后搜索结果列表不挤压错位 | 截图 `/tmp/ua-cards-chat-context-copy.png` 正常 | 是 |

## 5. 部署步骤记录

1. 执行 `scripts/deploy-frontend-cached.sh`。
2. 脚本复用 `code-scalpel-deps:e4e0e23df019434a`。
3. 重建并启动 `codescalpel-frontend`。
4. 通过 HTTP 和真实浏览器验证。

## 6. 实际验证结果

### 6.1 成功项

- Chat context 纯函数单测通过。
- 搜索模式既有测试通过。
- TypeScript、lint、生产构建通过。
- 3000 前端已部署。
- 真实浏览器搜索和复制成功，console error 为 0。

### 6.2 失败项

- 首次 Chat context 测试失败，原因是 Markdown escape 过度转义括号和文件路径点号，导致 prompt 可读性下降；已修复为仅转义容易破坏 Markdown 结构的字符。
- 浏览器无法读取剪贴板内容，原因是当前 HTTP 页面上 `navigator.clipboard.readText` 不可用；真实验证以复制成功状态为准，内容正确性由单元测试覆盖。

### 6.3 无法验证项

- 剪贴板实际内容无法在 HTTP 页面通过 `navigator.clipboard.readText` 读取。
- 风险: 低；写入动作返回成功状态，内容生成有单元测试。
- 替代验证: 单元测试断言 prompt 内容包含查询、组件、关系路径和使用要求。

## 7. 验证证据

- Vitest: 2 个测试文件、6 个测试通过。
- TypeScript: `npx tsc --noEmit` 通过。
- Lint/build: 通过，仅既有 warning。
- 部署: `codescalpel-frontend` Up，端口 `0.0.0.0:3000->3000`。
- HTTP: `HTTP/1.1 200 OK`。
- 浏览器: `CHAT_CONTEXT_COPY` 输出 `ariaLabel: "已复制"`，console error 0。
- 截图: `/tmp/ua-cards-chat-context-copy.png`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 否。
