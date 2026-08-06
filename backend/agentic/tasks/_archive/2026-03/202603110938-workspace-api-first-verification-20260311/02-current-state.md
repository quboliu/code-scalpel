# 202603110938-workspace-api-first-verification-20260311 现状分析

## 当前功能实现位置

- generation API：
  - `pkg/api/generation/`
- artifact API：
  - `pkg/api/artifact/`
- template API：
  - `pkg/api/template/`
- Studio 页面聚合能力：
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`

## 关键代码路径

本次验证涉及的主路径为：

1. `POST /api/v1/auth/login`
2. `GET /api/v1/templates`
3. `GET /api/v1/templates/:id/versions`
4. `POST /api/v1/projects/:id/generation/runs`
5. `GET /api/v1/projects/:id/generation/runs`
6. `GET /api/v1/generation/runs/:id`
7. `GET /api/v1/projects/:id/artifacts`
8. `GET /api/v1/artifacts/:id/content`
9. `GET /api/v1/artifacts/:id/report`
10. `POST /api/v1/artifacts/:id/feedback`
11. `GET /api/v1/artifacts/:id/feedback`
12. `POST /api/v1/artifacts/:id/revisions`
13. `GET /api/v1/artifacts/:id/lineage`

## 数据流/调用链

- 用户登录后获取 token
- 选择模板与模板版本
- 基于项目与模板版本创建 generation run
- generation-worker 消费 run 并持久化 artifact
- artifact 报告与 evidence/workflow 信息从 artifact/report API 暴露
- feedback 绑定到 artifact
- revision API 基于 artifact 创建新的 generation run
- lineage API 返回 revision chain

## 已知问题

- DeepSeek provider 的响应时延可能导致 generation run 等待较久
- revision run 创建后是否立即生成新 artifact，需要依赖 worker 正常消费
- 线性 lineage 已支持，但分叉树不在当前范围

## 与本次需求相关的模块、接口、配置、表结构

### 相关接口

- 认证接口
- 模板接口
- generation run 接口
- artifact / report / feedback / revision / lineage 接口

### 相关数据

- `templates`
- `template_versions`
- `generation_runs`
- `generation_artifacts`
- `generation_feedback`

## 可能受影响的上下游

- 上游：本地当前测试项目的数据会继续增长
- 下游：若工作台主链路验证通过，可作为后续 UI / CLI 验证的真实数据基线
