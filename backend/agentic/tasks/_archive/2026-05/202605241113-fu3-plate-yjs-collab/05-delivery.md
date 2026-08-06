# 05 交付总结与闭环

## 文档信息

- Task ID: 202605241113-fu3-plate-yjs-collab
- 需求标题: FU3 前端 Markdown 编辑器接入 Yjs / Hocuspocus 协作客户端
- 日期: 2026-05-24
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- `web/app/package.json` 新增 `@hocuspocus/provider`、`yjs`、`y-protocols` 依赖声明。
- 新增 `useSpaceCollab` hook，负责 collab-token 请求、Hocuspocus provider 创建、status、awareness peers 和 destroy。
- `MarkdownEditor` 新增可选 `collab` prop，并降级显示 peers badge。
- `SpaceEditorHost` 只在 Markdown 分支传递 collab。
- `SpaceShell` 新增默认关闭的“协作模式: ON / OFF”开关，并只对 Markdown 文件启用 collab hook。
- `SpaceToolbar` 新增 Markdown 协作开关 UI。

### 2. 为什么这么改

- 用户要求渐进式接入，不破坏既有保存、加载和 dirty tracking。
- `@udecode/plate-yjs` 在当前环境无法确认可用，且直接绑定 Plate-Yjs 风险较高，因此按要求降级到 peers badge。
- 协作默认 OFF，避免上线后不可控地影响现有编辑体验。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/package.json` | 修改 | 增加 Yjs/Hocuspocus 相关依赖声明 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts` | 新增 | collab hook |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx` | 修改 | 可选 collab prop 和 badge |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx` | 修改 | Markdown 分支传递 collab |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx` | 修改 | 协作模式开关 |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx` | 修改 | collab enabled 状态和 hook 调用 |
| `tasks/202605241113-fu3-plate-yjs-collab/*` | 新增 | 任务文档与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 有。
- 详情: 前端读取 `NEXT_PUBLIC_HOCUSPOCUS_URL`；未配置时默认 `ws://localhost:1234`。

#### 4.2 接口变更

- 是否有: 无新增接口。
- 详情: 前端消费既有 `GET /api/v1/projects/:id/space/items/:itemId/collab-token`。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 不涉及数据库或存储结构变更。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要。若安装依赖后前端构建或 Markdown 保存冒烟失败，应回滚本任务前端改动。

#### 5.2 回滚方式

- 移除 `use-space-collab.ts`。
- 回退 `MarkdownEditor.tsx`、`SpaceEditorHost.tsx`、`SpaceToolbar.tsx`、`SpaceShell.tsx` 中的 collab 改动。
- 从 `package.json` 和安装后生成的 lockfile 中移除新增依赖。

### 6. 已知限制

- 当前未接入 Plate-Yjs 正文同步，已明确降级到 peers badge。
- `npm install --prefix web/app` 因网络超时未完成，`package-lock.json` 未更新。
- 当前沙箱禁止监听本地端口，无法完成浏览器启动和保存功能症状级冒烟。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 加 npm 依赖 | ⚠️ 部分完成 | `package.json` 已加；install/lockfile 因网络阻塞未完成 |
| 新 `useSpaceCollab` hook | ✅ 完成 | disabled、token、provider、awareness peers、destroy 均已实现 |
| `MarkdownEditor` 最小接入 | ✅ 完成 | 新增可选 prop；降级到 peers badge，未改保存链路 |
| SpaceShell 传 collab handle | ✅ 完成 | 只对 Markdown 文件传递 |
| toggle UI | ✅ 完成 | 默认 OFF |
| 不改 Go service / 其他编辑器 | ✅ 完成 | 未触碰 Go 与其他编辑器逻辑 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 协作默认关闭 | ✅ | `collabEnabled` 初始值为 `false` |
| AC-2 手动开启请求 token 并创建 provider | ⚠️ | 代码已实现，环境未能浏览器验证 |
| AC-3 peers 状态 | ⚠️ | awareness update 解析已实现，环境未能浏览器验证 |
| AC-4 非 Markdown 不受影响 | ✅ | `SpaceEditorHost` 只在 markdown 分支传 collab |
| AC-5 类型检查 | ✅ | 原始 tsc 仅有用户允许过滤的 `services-i18n.test.tsx` 历史债；过滤后通过 |

### 9. 验证证据汇总

- `git diff --check` 通过。
- `npx tsc --noEmit` 仅命中 `services-i18n.test.tsx` 历史 type debt。
- 过滤历史 type debt 后 TypeScript 检查通过。
- `npm view @udecode/plate-yjs@^48` 返回 DNS `EAI_AGAIN`，因此降级到 peers badge。
- `npm install --prefix web/app` 超时，lockfile 未更新。
- `npm run dev` 因 `listen EPERM` 被沙箱阻止。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| npm install 未完成 | lockfile 未更新，真实依赖未落地 | 是 | 在可联网环境执行 `npm install --prefix web/app` |
| dev server 无法启动 | 无法确认浏览器 console 和保存冒烟 | 是 | 在允许端口监听的环境启动前端验证 |
| Plate-Yjs 未接入 | 仅有 provider/peers，不同步正文 | 否 | 后续单独任务验证 Plate-Yjs v48 API |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 暂不建议直接发布。
- 发布条件: 完成依赖安装、lockfile 更新、前端启动、Markdown 关闭协作保存冒烟、开启协作 token/WS 冒烟。
- 灰度建议: 保持默认 OFF，先给内部用户手动开启。
- 监控观察点: collab-token 请求错误、WebSocket 连接错误、浏览器 console、Markdown 保存 revision 冲突。

### 12. 后续待办

- 在可联网环境执行 `npm install --prefix web/app` 并提交 `package-lock.json`。
- 在可监听端口环境执行前端启动与浏览器冒烟。
- 如后续需要正文同步，单独评估 Plate-Yjs v48 或替代 binding。

### 13. 最终结论

- 本次任务是否闭环: 未完全闭环。
- 如未闭环，阻塞点: npm registry 网络不可达/超时；沙箱禁止本地端口监听，无法完成依赖安装、lockfile 更新和症状级前端冒烟。
