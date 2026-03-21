# 部署与验证

## 构建检查
- Go 编译通过，无编译错误 ✅
- Docker 镜像重建成功（server、frontend） ✅

## 单元测试 (make test-unit)
```
ok  github.com/quboliu/code-scalpel/backend/pkg/agent        1.555s  (13 tests)
ok  github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang  6.180s
ok  github.com/quboliu/code-scalpel/backend/pkg/rag          0.008s
```
全部通过 ✅

### Agent Engine 新增测试用例
| 测试 | 场景 | 结果 |
|------|------|------|
| TestExecuteStrategy_PanicRecovery | executor panic → session 标记为 failed | ✅ PASS |
| TestExecuteStrategy_SynthesisPanic | LLM synthesis panic → session 标记为 failed | ✅ PASS |
| TestExecuteStrategy_LLMError | LLM 返回错误 → session 标记为 failed | ✅ PASS |
| TestExecuteStrategy_ContextTimeout | 执行超时 → session 标记为 failed | ✅ PASS |
| TestExecuteStrategy_SuccessPath | 正常执行 → session 标记为 success | ✅ PASS |
| TestExecuteFreeForm_PanicRecovery | 自由提问 panic → session 标记为 failed | ✅ PASS |
| TestExecuteFreeForm_ContextTimeout | 自由提问超时 → session 标记为 failed | ✅ PASS |
| TestEventBroadcasting | SSE 事件广播正确性 | ✅ PASS |
| TestCancelSession | 取消正在运行的 session | ✅ PASS |
| TestListSessions | 列出 session 历史 | ✅ PASS |

## 集成测试 (make test-integration)
```
ok  github.com/quboliu/code-scalpel/backend/tests/integration  0.179s
```
| 测试 | 子项 | 结果 |
|------|------|------|
| TestAuthLogin | valid/invalid/missing | ✅ PASS |
| TestAuthRegister | new user/duplicate | ✅ PASS |
| TestHealthEndpoint | - | ✅ PASS |
| TestReadinessEndpoint | - | ✅ PASS |
| TestProjectsCRUD | Create/Get/List/CreateMissing/Delete/GetDeleted | ✅ PASS |
| TestUploadFlow | GetUploadURL/ConfirmWithoutUpload | ✅ PASS |
| TestUnauthorizedAccess | GET/POST/GET nonexistent | ✅ PASS |
| TestGraphAPI | - | ⏭ SKIP (需 TEST_PROJECT_ID) |
| TestAgentSessions | - | ⏭ SKIP (需 TEST_PROJECT_ID) |

## E2E 测试 (make test-e2e)
```
ok  github.com/quboliu/code-scalpel/backend/tests/e2e  21.190s
```
| 步骤 | 操作 | 结果 |
|------|------|------|
| 1 | 创建项目 | ✅ PASS |
| 2 | 获取上传 URL | ✅ PASS |
| 3 | 上传 gin.zip | ✅ PASS |
| 4 | 确认上传 | ✅ PASS |
| 5 | 触发分析 | ✅ PASS |
| 6 | 等待分析完成 | ✅ PASS (约 20s) |
| 7 | 验证知识图谱 | ✅ PASS |
| 8 | 验证文件树 | ✅ PASS |
| 9 | 验证文件内容 | ✅ PASS |
| 10 | 验证项目列表 | ✅ PASS |
| 11 | 验证 Job 列表 | ✅ PASS |

## 部署验证
- Server 重建并部署成功 ✅
- Frontend 已在之前修复 agent 页面时重建 ✅
