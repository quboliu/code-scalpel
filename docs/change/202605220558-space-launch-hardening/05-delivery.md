# 交付总结与闭环

## 文档信息

- Task ID: 202605220558-space-launch-hardening
- 日期: 2026-05-22

## 变更说明

本轮修复完成以下事项：

1. 修复 `pkg/agent` 测试 schema 缺少 `skills.project_id` 的问题。
2. 修复 SQLite `:memory:` 测试库在 Agent goroutine 中使用不同连接导致 `no such table` 的不稳定问题。
3. 新增 Space multipart 上传接口 `POST /projects/:id/space/upload`。
4. Space 支持上传 Markdown、CSV、Graphviz、SVG、PNG、JPEG；PNG/JPEG 使用 base64 inline 存储，限制 5MB。
5. Space 前端新增上传按钮和 PNG/JPEG 图片预览。
6. profile-card 生成失败时会把 profile group 和 outbox job 标记为 failed，避免长期停留在 generating/processing。

## 为什么这么改

开发阶段没有历史 Space 数据需要迁移，因此优先保证功能闭环和测试稳定性。图片文件暂时采用受限 inline base64，是为了让内置项目、内置文档和图可以直接上线验证；未来若要支持大文件，再迁移到对象存储。

## 改动文件

- `pkg/agent/engine.go`
- `pkg/agent/engine_recovery_test.go`
- `pkg/agent/space_profile.go`
- `pkg/api/space/handler.go`
- `pkg/api/space/service.go`
- `web/app/src/lib/api.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
- `docs/change/202605220558-space-launch-hardening/*`

## 配置/接口/数据变更

- 新增接口：`POST /api/v1/projects/:id/space/upload`
- 无新增配置。
- 无新增数据库表；复用已有 Space 表。

## 闭环验收

| 验收项 | 状态 | 说明 |
| --- | --- | --- |
| 修复 `pkg/agent` 测试失败 | 通过 | `go test ./pkg/agent` 通过 |
| Space 支持图片上传预览 | 通过 | 后端支持 PNG/JPEG base64，前端 `<img>` 预览 |
| Space 支持 SVG/Graphviz/Markdown/CSV | 通过 | 文本类文件 UTF-8 inline 存储和预览 |
| profile-card 失败状态闭环 | 通过 | strategy 失败/超时/panic 后回写 failed |
| 全仓库 Go 测试 | 通过 | `go test ./...` 通过 |
| 前端生产构建 | 通过 | `npm run build` 通过 |

## 已知限制

1. PNG/JPEG 当前限制 5MB，且存入数据库 inline base64；大文件对象存储后续再做。
2. CSV 编辑仍是基础 textarea + 表格预览。
3. 未在真实 LLM 环境执行 profile-card 生成内容质量验收。

## 上线建议

可以进入开发环境上线验证。由于当前没有历史生产数据，若出现问题可直接清理 `project_space_*` 表并重新分析内置项目。上线后建议按以下顺序验收：

1. 打开 `/agent-workbench/workflows` 确认 `project_profile_card` 可见。
2. 重新分析一个内置项目，确认 Space 自动出现 `profile-card.md` / `profile-card.en.md`。
3. 在 Space 上传 PNG/JPEG/SVG/DOT/CSV/MD 并逐一预览。
4. 编辑 Markdown/CSV 并刷新确认 revision 生效。
