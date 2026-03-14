# 202603110938-workspace-api-first-verification-20260311 验证说明

## 构建/编译检查

- 本次任务未修改服务端、前端或 worker 代码，未执行额外构建。
- 验证重点改为运行态 API 冒烟与真实数据链路校验。

## 单元测试

- 本次任务无代码变更，未新增单元测试。

## 集成测试

- 未单独编写自动化集成测试脚本。
- 采用 API-first 手工集成验证替代，覆盖模板、run、artifact、feedback、revision、lineage 主链路。

## 核心场景冒烟验证

已完成，覆盖以下核心步骤：

1. 登录获取 token
2. 查询模板列表与分类，确认重置后为空
3. 创建最小可用模板与默认版本
4. 复用已完成源码分析项目 `96eab938-68c1-464a-a415-389cb6777742`
5. 创建 generation run `23359557-5bef-4c82-8354-cc1b72d431df`
6. 轮询 run 到 `success`
7. 查询 artifact 列表并获取 `v1` content 与 report
8. 提交 feedback
9. 基于 artifact 创建 revision run `a80da2d1-c9f6-4678-bdb2-e63b4e01ec69`
10. 轮询 revision run 到 `success`
11. 查询 `v2` artifact content、report 与 lineage

## 部署步骤记录

- 本轮未重置环境，直接复用当前已恢复的本地 compose 服务：
  - `codescalpel-server`
  - `codescalpel-generation-worker`
  - `codescalpel-postgres`
  - `codescalpel-minio`
  - `codescalpel-neo4j`
- 所有验证均通过 `http://localhost:8080/api/v1` 直接调用完成。

## 实际验证结果记录

### 1. 认证与模板

- `POST /auth/login` 成功，使用管理员账号获取 bearer token。
- `GET /templates` 与 `GET /template-categories` 初始返回空列表，符合全量重置后的预期。
- `POST /templates` 成功创建模板：
  - template id: `c2964281-1413-4bca-9da5-65b616094041`
  - slug: `workspace-verification-template-20260311`
- `POST /templates/:id/versions` 成功创建默认版本：
  - version id: `86af1d9f-ef68-4b08-b131-e5f71daf89ca`
  - version no: `1`

### 2. generation run

- `POST /projects/96eab938-68c1-464a-a415-389cb6777742/generation/runs` 成功：
  - run id: `23359557-5bef-4c82-8354-cc1b72d431df`
  - mode: `document`
  - target_kind: `workspace-verification`
  - provider/model: `deepseek/deepseek-chat`
- `GET /generation/runs/:id` 轮询终态成功：
  - status: `success`
  - started_at: `2026-03-11T13:34:08Z`
  - completed_at: `2026-03-11T13:34:32Z`
  - retrieval_candidate_hits: `8`
  - retrieval_evidence_count: `4`
- workflow steps 全部成功：
  - `prepare_context`
  - `retrieve_evidence`
  - `generate_artifact`
  - `persist_artifact`

### 3. artifact 与 report

- `GET /projects/:id/artifacts` 返回 `v1` artifact：
  - artifact id: `0505b886-6c36-4876-bf0d-54543711766c`
  - version no: `1`
- `GET /artifacts/:id/content` 成功返回中文 markdown 正文。
- `GET /artifacts/:id/report` 成功返回 generation report，包含：
  - source analysis job
  - request_config
  - template version
  - persisted context items
  - evidence coverage
  - workflow steps
- report 中证据覆盖结果：
  - candidate hits: `8`
  - selected snippets: `4`
  - 证据文件包含 `src/cmd/cgo/internal/test/callback.go` 等热点文件

### 4. feedback 与 revision

- `POST /artifacts/0505b886-6c36-4876-bf0d-54543711766c/feedback` 成功：
  - feedback id: `d96fd12d-5a96-41fa-a671-e88d3e04942a`
  - feedback_type: `needs_revision`
  - rating: `4`
- `GET /artifacts/:id/feedback` 成功返回 1 条 feedback。
- `POST /artifacts/0505b886-6c36-4876-bf0d-54543711766c/revisions` 成功创建 revision run：
  - run id: `a80da2d1-c9f6-4678-bdb2-e63b4e01ec69`
- revision run 轮询终态成功：
  - status: `success`
  - completed_at: `2026-03-11T13:36:45Z`
  - artifact_version: `2`
  - retrieval_evidence_count: `4`

### 5. lineage

- `GET /projects/:id/artifacts` 返回 2 个版本：
  - `v1` artifact id: `0505b886-6c36-4876-bf0d-54543711766c`
  - `v2` artifact id: `e62630e1-00ee-4fab-8961-54200df4dd8a`
- `v2.parent_artifact_id = v1.id`，父子关系正确。
- `GET /artifacts/e62630e1-00ee-4fab-8961-54200df4dd8a/lineage` 成功返回完整线性链：
  - root artifact id: `0505b886-6c36-4876-bf0d-54543711766c`
  - selected artifact id: `e62630e1-00ee-4fab-8961-54200df4dd8a`
  - total: `2`

### 6. revision 结果检查

- `GET /artifacts/e62630e1-00ee-4fab-8961-54200df4dd8a/content` 成功返回 `v2` 内容。
- `GET /artifacts/e62630e1-00ee-4fab-8961-54200df4dd8a/report` 成功返回 revision report。
- revision report 的 `data_sources` 中包含：
  - `revision_parent_artifact`
  - 带 revision comment 的 `request_config`
- 这表明 revision 链路已显式关联父 artifact 与修订请求。

## 风险与替代验证

- 若 DeepSeek 调用耗时过长，可先验证 run 创建与 worker 消费，再等待终态
- 若 revision 产生新 artifact 需要较长时间，可先验证 revision run 创建，再继续轮询
- 本次未进行浏览器内 Studio 交互验证，因此未覆盖页面态展示细节
