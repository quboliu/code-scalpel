# 05 交付总结与闭环 — 修复 templates 迁移残留

## 文档信息

- Task ID: 202605200627-fix-stale-template-refs
- 任务级别: A 级
- 日期: 2026-05-20

## 变更说明

### 改了什么

修复用户浏览器测试报告的两个 500，并预防性修掉一个同源潜伏 Bug：

| 文件 | 改动 |
| --- | --- |
| `pkg/api/observability/service.go` | `collectGenerationData` 的 `.Preload("Template")` → `.Preload("DiagramSet")` |
| `pkg/agent/tools/generation.go` | `GenerateWithTemplateTool` 的 `Parameters`/`Validate` 由 `template_*` 对齐为 `diagram_set_*`，补 `reference_document_ids` |
| `pkg/api/files/handler.go` | `handleError` default 分支新增未映射错误日志 |

### 为什么这么改

三处均为任务 202605191058（templates → diagram-sets 迁移）的残留：191058 改了
调用点却漏改 Preload / 工具参数声明。GORM Preload 不存在的关系会直接报错，
导致整个可观测面板 500。

### 运维修复（非代码）

「加载仓库目录失败」的根因不是代码缺陷，而是任务 202605200029 验证跨机预签名
上传时，PUT 测试文件覆盖了 gin 项目的 `source.zip`。已重新上传真实 gin zip 修复。
教训记入 commands.md。

### 是否有配置/接口/数据变更

无。纯后端 Bug 修复，不涉及 schema、对外契约、配置。

### 回滚预案

`git revert` 本任务 commit 即可。

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| files/tree 200 | ✅ |
| observability overview/summary/agent 200 | ✅ |
| go build + docker build 通过 | ✅ |
| 无其它 templates 残留查询 | ✅ |
| 5 份交付文档齐全 | ✅ |

验证证据见 04-verification.md（症状级，逐端点真实 HTTP）。

## 遗留问题

- `pkg/agent/tools/generation.go` 工具的 agent 端到端调用未单独冒烟（见 04 已知限制）

## 上线建议

可发布。纯后端修复，编译 + 症状级验证通过。

## 提交记录

- `fix(generation): 修复 observability/agent-tool 的 templates 迁移残留`（本 commit）
