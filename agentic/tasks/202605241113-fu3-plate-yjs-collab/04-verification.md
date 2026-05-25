# 04 部署与验证

## 文档信息

- Task ID: 202605241113-fu3-plate-yjs-collab
- 需求标题: FU3 前端 Markdown 编辑器接入 Yjs / Hocuspocus 协作客户端
- 日期: 2026-05-24
- 执行人: Codex
- 部署环境: 本地 Codex 沙箱，网络受限，禁止本地端口监听

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 依赖安装 | `timeout 120 npm install --prefix web/app` | ❌ 未通过 | npm registry 网络超时；`package-lock.json` 未能更新 |
| TypeScript | `npx tsc --noEmit` | ⚠️ 有历史错误 | 仅 `src/__tests__/tasks/services-i18n.test.tsx` Observability mock 缺少 `success_runs`、`failed_runs`、`cancelled_runs` |
| TypeScript 过滤历史债 | `npx tsc --noEmit --pretty false` 后过滤 `services-i18n.test.tsx` 错误块 | ✅ 通过 | 输出 `Only services-i18n.test.tsx historical type debt filtered` |
| 空白检查 | `git diff --check -- ...` | ✅ 通过 | 无 whitespace error |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端单测 | 未执行 | 不适用 | 需求明确本任务不写单测；时间范围内以类型检查和冒烟为主 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| collab-token + Hocuspocus provider | 开启协作模式后请求 token 并连接 WS | ⚠️ 未完成 | 新增依赖未安装，且沙箱禁止启动本地前端服务 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 协作默认关闭 | Markdown 打开后不创建 provider，不影响 draft/save | 静态检查确认 `collabEnabled=false`，`useSpaceCollab` 返回 disabled | ✅ |
| 非 Markdown 不受影响 | 不传 collab 给其他编辑器 | 静态检查确认 `SpaceEditorHost` 只在 markdown 分支传给 `MarkdownEditor` | ✅ |
| peers badge 降级 | provider 存在时显示 `👥 N peers connected` | 代码已实现，未做浏览器症状级验证 | ⚠️ |
| 前端启动 | dev server 启动且无新 console error | `npm run dev` 因沙箱 `listen EPERM` 无法监听端口 | ❌ 环境阻塞 |

## 5. 部署步骤记录

1. 修改前端依赖声明，增加 `@hocuspocus/provider`、`yjs`、`y-protocols`。
2. 新增 `useSpaceCollab` hook，并接入 Markdown 编辑器链路。
3. 尝试执行 `npm install --prefix web/app`，但 npm registry 网络不可达/超时。
4. 执行 TypeScript 检查并过滤用户允许的历史 type debt。

## 6. 实际验证结果

### 6.1 成功项

- 需求、现状、设计文档已完成。
- 最小协作客户端代码已实现。
- `git diff --check` 通过。
- TypeScript 检查在过滤 `services-i18n.test.tsx` 历史类型债后无新增错误。

### 6.2 失败项

- `npm view @udecode/plate-yjs@^48 version --prefix web/app` 失败，DNS `EAI_AGAIN`。
- `timeout 120 npm install --prefix web/app` 超时，未更新 lockfile。
- `npm run dev -- --hostname 127.0.0.1 --port 3017` 失败，沙箱返回 `listen EPERM`。

### 6.3 无法验证项

- 原因: 当前沙箱网络受限且禁止本地端口监听。
- 风险: 新增依赖真实安装后的 lockfile 和浏览器启动仍需在可联网、可监听端口的本机环境确认。
- 替代验证: 静态类型检查、diff 检查、代码路径复查。

## 7. 验证证据

- `npx tsc --noEmit`: 仅有 `services-i18n.test.tsx` 历史类型错误。
- 过滤后类型检查输出: `Only services-i18n.test.tsx historical type debt filtered`。
- npm 查询错误: `getaddrinfo EAI_AGAIN registry.npmjs.org`。
- dev server 错误: `listen EPERM: operation not permitted 127.0.0.1:3017`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 未完全满足；代码已就绪，但依赖安装和浏览器启动冒烟受环境阻塞。
- 是否存在阻塞: 是。需要在可访问 npm registry 且允许本地端口监听的环境中执行 `npm install --prefix web/app`、`npx tsc --noEmit`、前端启动与 Markdown 保存冒烟。
