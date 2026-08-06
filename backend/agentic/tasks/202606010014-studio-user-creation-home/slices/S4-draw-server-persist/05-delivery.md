# 05 交付总结与闭环

## 文档信息

- Task ID: 202606010457-draw-server-draft-persistence
- 需求标题: Draw 服务端持久化草稿
- 日期: 2026-06-01
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- DrawShell 改为使用服务端 DiagramSet 草稿 hook，不再把 IndexedDB `useDrawProject` 当真源。
- 新增 `useServerDiagramDraft`，负责懒创建、深链绑定、hash 规整、防抖 PATCH、手动保存 flush、保存状态。
- TopToolbar 增加 `saveBadge` slot，Draw 顶栏显示保存中、已保存、失败。
- 前端 DiagramSet PATCH payload 增加 `engine`。
- 后端 `UpdateDiagramSetRequest` 与 `Service.Update` 支持 owner PATCH engine。
- 用户/AI 创建 DiagramSet 时明确写入 `status=draft`。
- 新增单测覆盖 owner 可 PATCH engine。

### 2. 为什么这么改

Draw 创作需要让服务端 DiagramSet 成为 Studio 可见、跨设备可恢复的真源。懒创建避免打开 Draw 就制造空草稿；深链绑定避免从 Studio 打开后编辑丢回 IndexedDB 或另建副本；engine PATCH 确保切引擎后的资产能正确恢复。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/workbench/draw/hooks/useServerDiagramDraft.ts` | 新增 | 服务端草稿生命周期 hook |
| `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx` | 修改 | 接入服务端草稿 hook、保存徽标、手动保存 flush、标题改名 |
| `web/app/src/app/(dashboard)/workbench/draw/components/layout/TopToolbar.tsx` | 修改 | 增 `saveBadge` 渲染位 |
| `web/app/src/app/(dashboard)/workbench/draw/hooks/useDiagramSets.ts` | 修改 | PATCH payload 支持 `engine` |
| `pkg/api/diagramset/dto.go` | 修改 | `UpdateDiagramSetRequest` 增可选 `Engine` |
| `pkg/api/diagramset/service.go` | 修改 | PATCH engine，engine/source 改动触发 thumbnail pending 与 reindex；Create 写 draft |
| `pkg/api/diagramset/service_test.go` | 修改 | 增 engine PATCH 单测，并锁定 Create draft status |
| `agentic/tasks/202606010457-draw-server-draft-persistence/` | 新增 | 任务文档与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。

#### 4.2 接口变更

- 是否有: 是。
- 详情: `PATCH /diagrams/:id` 请求体新增可选 `engine`，枚举值与创建接口一致。向后兼容，不影响旧客户端。

#### 4.3 数据变更

- 是否有: 是。
- 详情: 用户创建的 DiagramSet 明确为 `status=draft`；自动保存会更新同一 DiagramSet 的 `source` 与 `engine`。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，因改动 Draw 主持久化路径。

#### 5.2 回滚方式

- 回退 DrawShell 对 `useServerDiagramDraft` 的接入，恢复 `useDrawProject`。
- 如需完整回退，移除后端 DTO/service/test 的 engine PATCH 改动。

### 6. 已知限制

- 本轮没有启动浏览器端到端环境；症状级 POST/PATCH 观测留给 primary 的 puppeteer 验证。
- IndexedDB 模块保留但不再由 DrawShell 读写；未做旧 IndexedDB 项目迁移。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 懒创建，防空草稿 | 完成 | 仅 source 非空且不同于当前引擎 defaultSource 时 POST |
| 服务端自动存 | 完成 | active id 后 1000ms 防抖 PATCH，同步 `name/engine/source` |
| 深链即绑定 | 完成 | 支持 `#diagram` 与旧 `#load-diagram`，GET 后绑定并规整 hash |
| 保存状态指示 | 完成 | 顶栏显示保存中/已保存/失败 |
| IndexedDB 非真源 | 完成 | DrawShell 不再使用 `useDrawProject`；`persistence.ts` 保留 |
| 后端 engine PATCH | 完成 | DTO/service/test 已补齐 |
| 不改 Studio +New / publish | 完成 | 未修改相关逻辑 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 空白进入不创建草稿 | 满足 | `hasUserContent` 对 defaultSource 返回 false |
| AC-2 首次真实编辑懒创建 | 满足 | `useServerDiagramDraft` auto-create effect |
| AC-3 继续编辑 PATCH 同一条 | 满足 | active id ref + 防抖 `saveNow` |
| AC-4 深链绑定 | 满足 | hash effect 同时读 `diagram` / `load-diagram` |
| AC-5 保存状态可见 | 满足 | `DrawSaveBadge` + `TopToolbar.saveBadge` |
| AC-6 后端 engine PATCH | 满足 | `TestOwnerCanPatchEngine` 通过 |

### 9. 验证证据汇总

- `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` 通过。
- `GOCACHE=/tmp/codex-go-build-cache /usr/local/go/bin/go build ./...` 通过。
- `npm run build`（`web/app`）通过。
- `git diff --check` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未做真实浏览器端到端 | 不能在本轮证明实际登录态网络请求顺序 | 否 | primary 按计划用隔离栈 puppeteer 验证 |
| 旧 IndexedDB 项目未迁移 | 用户旧本地项目不会自动进入 Studio | 否 | 后续如需要可做一次性导入入口 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 可进入 primary E2E 复验后发布。
- 发布条件: 真实浏览器验证 POST/PATCH/hash 绑定符合预期。
- 灰度建议: 观察 Studio draft 数量与 `/diagrams` POST 激增情况。
- 监控观察点: `/diagrams` POST/PATCH 错误率、空 source 草稿数量、用户反馈的草稿丢失或串写。

### 12. 后续待办

- primary 运行隔离栈 puppeteer 端到端验证。
- 若用户需要，后续可补旧 IndexedDB 项目迁移或导入体验。

### 13. 最终结论

- 本次任务是否闭环: 是，除真实浏览器 E2E 由 primary 复验外，代码实现与构建/单测验证已闭环。
- 如未闭环，阻塞点: 无。
