# 04 验证记录：Cody Display Projection 收敛

## 验证范围

本任务为后端 A 级重构，未修改数据库 schema、HTTP DTO、前端或部署配置。验证重点：

- `ConversationStore` 是否不再暴露 Cody display DTO。
- Cody display projection 是否保持历史显示 parity。
- AdvisorEngine 读路径是否编译通过。
- Go 测试与 diff 检查是否通过。

## 已执行验证

### 搜索检查

命令：

```bash
rg -n "LoadDisplayMessages|AdvisorMessage|displayTextAndMetadataFromComposedQuery|displayMessageMetadata" pkg/agent internal/models -g '*.go'
```

结果：

- `LoadDisplayMessages` 已从代码中移除。
- `AdvisorMessage` 只在 `cody_display.go`、`advisor.go` 返回签名、`internal/models/advisor.go` DTO 与对应测试中出现。
- `ConversationStore` 不再出现 `AdvisorMessage` 或 display metadata helper。

### Go 测试

命令：

```bash
go test ./pkg/agent ./pkg/api/advisor
```

结果：

- `pkg/agent` 通过。
- `pkg/api/advisor` 编译通过，无测试文件。

覆盖点：

- `LoadHistory` 仍保留全轨迹与 tool_result replay role 恢复。
- Cody display projection 跳过 tool messages / tool_result carriers。
- Cody display projection 折叠连续 assistant bubble，只保留最终回答。
- Cody display projection 清理 Composer hydrated context，并生成 reference / command metadata。
- empty / unknown conversation display load 返回空切片。

### Diff 检查

命令：

```bash
git diff --check
```

结果：通过。

## 未执行验证

- 未启动后端服务做真实 `/advisor/conversations/:id` HTTP 冒烟；本轮不改 API shape，且 AdvisorEngine 与 API package 编译通过。

## 结论

验证通过。Cody display projection 已从 `ConversationStore` 抽出，Store 回到统一会话持久化职责。
