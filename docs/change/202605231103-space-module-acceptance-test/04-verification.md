# 04 - 验证与测试记录

## 文档信息

- Task ID: 202605231103-space-module-acceptance-test
- 日期: 2026-05-23
- 验证范围：Space 模块 9 种 file kind 全量验收 + P0 bug 修复

## 1. 构建与静态检查

| 命令 | 结果 |
|---|---|
| `bash -n scripts/space-acceptance-test.sh` | ✅ 语法 OK |
| `go build ./pkg/api/space/...` | ✅ exit 0 |
| `go test ./pkg/api/space/...` | ✅ ok |

## 2. 端到端自动化测试

命令：`bash scripts/space-acceptance-test.sh`

```
[PASS] test_create_markdown
[PASS] test_create_csv
[PASS] test_create_drawio_empty
[PASS] test_create_d2
[PASS] test_create_graphviz
[PASS] test_create_excalidraw
[PASS] test_unknown_file_kind
[PASS] test_upload_svg
[PASS] test_upload_png
[PASS] test_upload_jpg
[PASS] test_rename
[PASS] test_subtree_delete
[PASS] test_optimistic_lock
[PASS] test_revisions
pass: 14
fail: 0
```

**14 / 14 全过**，覆盖：

- 7 个创建测试（含 unknown 兜底）
- 3 个上传测试（svg / png / jpg）
- 4 个跨实体测试（rename / subtree_delete / optimistic_lock / revisions）

## 3. P0 Bug 发现与修复（含三方讨论纪要）

### 3.1 现象

跑 acceptance 第一遍时 `test_rename` 失败：

```
[FAIL] test_rename: target path missing
```

curl 复现：
- POST /items/rename 返回 200 + 新 item path 正确
- 但 GET /tree **完全找不到** rename 涉及的任何节点
- 进一步排查发现：**所有二级及以下子节点都不在 tree 输出里**

### 3.2 根因

`pkg/api/space/service.go:931` 函数 `buildTree`，第 969 行：

```go
parent.Children = append(parent.Children, *node)
```

`SpaceNode.Children` 字段在 `dto.go:23` 声明为值切片 `[]SpaceNode`。append 时是**值复制**：当后续往 `nodes[parentPath]` 这个指针上加孙子，那个早已被复制到祖父切片里的副本不会跟着更新。

例子 trace：

| 迭代 | 路径 | 动作 |
|---|---|---|
| 1 | `root` | 复制 root 节点（Children=[]）进 root.Children[0] |
| 2 | `root/sub` | 把 sub 节点指针挂到 nodes["root"].Children；但 root.Children[0] 是旧副本（Children 还是 []） |
| 3 | `root/sub/file.md` | 把 file 节点指针挂到 nodes["root/sub"].Children；但 root 看不到 |

结果：tree 输出从二级起全部为空。

### 3.3 三方讨论

| 评审方 | 文件 | 结论 |
|---|---|---|
| codex spark | `_codex-tree-bug.md`（66 行） | bug 确认；推荐方案 A（Children → []*SpaceNode）；范围 grep 显示同包内无其它同类 bug；sortChildren 兼容 |
| agy | `_agy-tree-bug.md`（首次 timeout）+ `_agy-tree-fix-review.md`（缩短提示后通过） | Q1 JSON 兼容（Go spec "Pointer values encode as the value pointed to"）；Q2 影响范围与 codex 一致；Q3 治本 |
| claude | grep 自核 | 影响面只 3 处（dto.go:23、service.go:969、service.go:983），与 codex/agy 一致 |

### 3.4 修复内容

| 文件 | 改动 |
|---|---|
| `pkg/api/space/dto.go:23` | `Children []SpaceNode` → `Children []*SpaceNode`，加 5 行注释说明 |
| `pkg/api/space/service.go:969` | `append(parent.Children, *node)` → `append(parent.Children, node)` |
| `pkg/api/space/service.go:983` | `sortChildren(&node.Children[i])` → `sortChildren(node.Children[i])` |

### 3.5 验证修复有效

修复后立即跑 acceptance：
- `test_rename`：✅ 从 FAIL 转 PASS
- 所有原本 PASS 的 13 个测试：✅ 仍然 PASS
- `go test ./pkg/api/space/...`：✅ ok（已有单元测试不破）

## 4. 另一次断言修正（非 bug，测试代码自身错）

第二次跑发现 `test_create_drawio_empty` FAIL：`defaultSource is empty or undefined`。

排查：A4 修复（前置任务 Round 1）让前端 `DiagramEditor` 在拿到空 content 时**前端兜底**渲染 defaultSource，**后端 API 直接返回空 content 是预期**。测试断言"GET /content 返回非空"是写错了。

修法：把 `test_create_drawio_empty` 改成只断言 `file_kind == "drawio"`，不要求 content 非空。

## 5. 容器与运行级验证

| 动作 | 结果 |
|---|---|
| `docker compose -f deployments/docker-compose.yml up -d --build server` | ✅ server recreate 成功 |
| `POST /api/v1/auth/login` | ✅ HTTP 200 + token |
| 14 个 acceptance 测试 | ✅ 全过 |

## 6. UI 视觉验证（待人工执行）

按 `runbook.md` 阶段三，**用户负责**走一遍 4 个 editor × 11 个状态。详细清单见 runbook 阶段 3.1-3.5。

## 7. 脚本本身的 bug 修复（实施过程中发现）

codex 生成的脚本初版有 4 个 bash 微 bug，已在本任务一并修：

| 问题 | 修法 |
|---|---|
| `json_get` / `tree_contains_path` / `json_find_id_by_name` 用 heredoc + here-string 双 stdin 重定向冲突，python 实际读取的是 payload 而非脚本 | payload 改走 argv 传，stdin 只承载 PY heredoc |
| `run_test_case` 配 `set -euo pipefail` + 内部 `return 1`，第一个 fail 就抛终止整套 | 用 `if cmd; then …` 包住 test 调用（if 条件天然抑制 errexit） |
| `api_request` 内部 `set +e ... set -e` 把外层 `set +e` 反转回 -e | 上面这一项的 fix 已经把 errexit 隔离在 if 条件内，不再受 api_request 翻转影响 |
| `test_upload_image` 实际只测 svg，命名误导 | 拆成 `test_upload_svg` + `test_upload_png` + `test_upload_jpg`，复用 `upload_and_check_kind` 帮助器 |

## 8. 遗留 / 不在本轮范围

- runbook 阶段三（UI 视觉验证）由用户人工跑，本任务文档不强制截图归档
- B6 Excalidraw 自定义 serde（前置任务遗留低优先级项）—— 当前我们的 test_create_excalidraw 只是 minimal JSON，不验证 Excalidraw schema 复杂场景
- agy 设计的 21 个高拟真样例素材（`_agy-samples-design.md`）—— 自动化只用了简化版，剩下的留给后续 UI 视觉验证时拷贝粘贴使用
