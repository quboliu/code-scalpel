# 需求分析

## 需求背景
1. 系统部署后，多个功能点击报错，缺少系统性的测试来发现和防止问题
2. "智能分析"的"新人导读"功能卡住（session 永久停留在 running 状态）
3. 当前测试覆盖极其薄弱：后端仅 10 个测试文件、前端仅 3 个测试文件，无 CI/CD、无 E2E 测试、无 API 端点测试

## 目标
1. 修复 agent engine 中 session 超时后状态不回收的 bug
2. 建立规范化、标准化的测试体系，包括：
   - Go 后端单元测试（API handler、service、worker）
   - Go 后端集成测试（数据库操作、完整分析流水线）
   - 端到端流程测试（使用 gin.zip 样例的完整流程）
   - 前端测试增强
   - 测试基础设施（helpers、fixtures、Makefile targets）

## 非目标
- 不涉及 CI/CD 流水线搭建（仅确保测试可本地运行）
- 不追求 100% 覆盖率（优先覆盖核心流程和已知问题点）

## 输入输出
- 输入：当前代码库、gin-v1.10.0.zip 样例
- 输出：完整的测试代码、测试配置、修复后的 agent engine

## 影响范围
- `pkg/agent/engine.go`（bug 修复）
- 新增测试文件（不影响生产代码）
- Makefile（新增测试 targets）

## 验收标准
1. agent engine 超时后 session 正确回收为 failed 状态
2. E2E 测试：gin.zip 从上传到图谱查询全流程可测试
3. API 端点测试覆盖核心接口
4. 所有测试可通过 `make test-*` 命令运行
5. 测试文档完整
