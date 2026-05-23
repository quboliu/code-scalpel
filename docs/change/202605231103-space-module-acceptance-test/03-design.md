# 03 - 方案设计

## 文档信息

- Task ID: 202605231103-space-module-acceptance-test
- 日期: 2026-05-23

## 1. 候选方案对比

### 方案 A：纯人工浏览器测试 + 截图归档

- ✅ 真症状级（用户怎么看就怎么测）
- ❌ 不可重复、不可自动化、回归成本高
- ❌ 容易遗漏边界

### 方案 B：纯后端 API 自动化（curl + 断言）

- ✅ 可重复跑、CI 友好
- ❌ 测不到前端编辑器渲染、Plate 状态、DnD 等 UI 维度
- ❌ 验收硬要求里"视觉对齐"做不到

### 方案 C（采纳）：自动化 + 人工分层

- 后端 API 走 bash 端到端脚本（`scripts/space-acceptance-test.sh`），14 个测试函数覆盖 9 种 file kind + 4 项跨实体操作
- 单元/集成层复用既有 `go test ./pkg/api/space/...` + 前端两个 vitest 用例
- UI 视觉层走人工 + runbook 清单（每个 editor + 模式列一项）

## 2. 测试矩阵

### 2.1 file kind × 操作矩阵（√ = 自动化覆盖；△ = 人工覆盖；空 = N/A）

| File kind | C1 创建 | C2 上传 | R2 读取 | U1 编辑保存 | U2 重命名 | D1 删除 | E1 错误处理 |
|---|---|---|---|---|---|---|---|
| markdown | √ | | √ | △ | √ (rename) | √ (subtree) | √ (optimistic_lock) |
| csv | √ | | √ | △ | √ | √ | √ |
| graphviz | √ | | √ | △ | √ | √ | √ |
| drawio | √ | | √ | △ | √ | √ | √ |
| excalidraw | √ | | √ | △ | √ | √ | √ |
| d2 | √ | | √ | △ | √ | √ | √ |
| image (png/jpg) | | √ | √ | △ | √ | √ | √ |
| svg | | √ | √ | △ | √ | √ | √ |
| unknown | √ | | √ | △ | √ | √ | √ |

跨实体操作（不分 file kind 共用）：rename / subtree_delete / optimistic_lock / revisions。

### 2.2 UI 视觉维度（runbook 阶段三）

| Editor | 模式 |
|---|---|
| MarkdownEditor | split / live / read |
| CsvEditor | text / grid |
| DiagramEditor | d2 / drawio / excalidraw / graphviz |
| ImageViewer | image / svg |

合计 4 editor × 11 状态 = 11 个 UI 验证点。

## 3. 最终方案

- **入口脚本**：`scripts/space-acceptance-test.sh`
- **测试 fixture**：
  - `scripts/testdata/space-1x1.png`（69 字节）
  - `scripts/testdata/space-1x1.jpg`（281 字节）
  - `web/app/public/favicon.svg`（已有）
- **测试 codeset**：脚本自建名为 `space-acceptance` 的 codeset，运行前清理上一轮残留
- **凭证**：默认 `admin@codescalpel.local / Admin123456!`，可被 `EMAIL` / `PASSWORD` env var 覆盖
- **可重复回归**：`bash scripts/space-acceptance-test.sh` 一行命令

## 4. 变更点清单

### 4.1 新增文件

- `scripts/space-acceptance-test.sh`（约 1080 行，由 codex spark 生成，经 claude 修正 4 处 bug）
- `scripts/testdata/space-1x1.png`、`scripts/testdata/space-1x1.jpg`（fixture）
- `docs/change/202605231103-space-module-acceptance-test/01-requirements.md`
- `docs/change/202605231103-space-module-acceptance-test/02-current-state.md`
- `docs/change/202605231103-space-module-acceptance-test/03-design.md`（本文件）
- `docs/change/202605231103-space-module-acceptance-test/04-verification.md`
- `docs/change/202605231103-space-module-acceptance-test/05-delivery.md`
- `docs/change/202605231103-space-module-acceptance-test/runbook.md`
- `docs/change/202605231103-space-module-acceptance-test/commands.md`
- 评审产物：`_agy-samples-design.md`、`_codex-script-report.md`、`_agy-tree-bug.md`、`_codex-tree-bug.md`、`_agy-tree-fix-review.md`

### 4.2 修改文件（P0 bug 修复，捎带）

| 文件 | 变更 |
|---|---|
| `pkg/api/space/dto.go` | `SpaceNode.Children` 从 `[]SpaceNode` 改为 `[]*SpaceNode`，加注释说明 |
| `pkg/api/space/service.go` | `buildTree:969` 把 `*node` 改为 `node`（不再值复制）；`sortChildren:983` 把 `&node.Children[i]` 改为 `node.Children[i]`（已是指针） |

## 5. 接口/数据/配置变更

- **无 API contract 变更**（JSON 输出格式不受 Go 指针/值切片差异影响，参 Go spec：Pointer values encode as the value pointed to）
- **无 DB schema 变更**
- **无配置变更**

## 6. 兼容性影响

- 前端 TS 接口 `web/app/src/lib/api.ts:SpaceNode.children?: SpaceNode[]` **完全兼容**（JSON 序列化输出一致）
- 已有调用 `buildTree` / `sortChildren` 的代码只在同包内（`pkg/api/space/service.go`），全部就地修复
- 没有用户态行为变化（前端 UI 之前看到的文件树本来就被 bug 截断，修复后看到的子节点是新增的、是正确的，**等价于"以前看不见，现在能看见了"**）

## 7. 回滚方案

| 情况 | 回滚动作 |
|---|---|
| 验收脚本本身有 bug，但 bug fix 没事 | 单独 revert 脚本文件，留 dto.go + service.go 改动在 main |
| dto.go 改动引发其它模块崩溃 | `git revert` 本 commit（影响面很小，只在 space 包内） |
| 完整失败 | `git revert <commit>` 直接回到本任务之前的 main HEAD |

## 8. 风险评估

| 风险 | 等级 | 缓解 |
|---|---|---|
| `[]*SpaceNode` 引发的 nil pointer panic | 低 | sortChildren 内 `node.Children[i]` 不会是 nil（buildTree 不会 append nil）；已有 go test ./pkg/api/space/ 通过验证 |
| 测试 codeset 在生产被误删 | 低 | 命名空间 `space-acceptance`，与真实业务 codeset 不冲突 |
| fixture 二进制文件 commit 仓库膨胀 | 低 | 总共 350 字节 |
| acceptance 脚本依赖 python3 | 低 | 几乎所有 Linux/macOS 都有 python3，且只用 stdlib |

## 9. 验证方案

参 `runbook.md`：阶段一（自动化必跑）+ 阶段二（单元集成测试）+ 阶段三（UI 视觉，人工）。

合并门禁：14/14 PASS + go test 通过 + 前端两个测试通过 + UI 至少跑过 markdown live + 一个 image + 一个 diagram。
