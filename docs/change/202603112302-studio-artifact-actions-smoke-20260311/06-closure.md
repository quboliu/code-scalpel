# 闭环说明：202603112302-studio-artifact-actions-smoke-20260311

## 需求是否完成

已完成。

本次已把 Studio artifact 详情页关键动作纳入浏览器 smoke。

## 验收项是否逐条满足

### 1. 通过固定命令执行 smoke

已满足。

- 命令仍为：`npm --prefix web/app run smoke:studio`

### 2. artifact 详情关键动作是否被真实触发

已满足。

已覆盖：

- 提交反馈
- 创建修订
- 下载产物
- 下载报告

### 3. 结果摘要是否包含动作级结果

已满足。

- `studio-smoke-result.json` 中已包含 `activity_actions.checks` 与 `notices`

### 4. 是否产出验证证据

已满足。

- 产出 HTML 与 JSON 证据文件到 `.tmp/studio-smoke/`

## 验证证据

- 构建：
  - `npm --prefix web/app run build`
- smoke：
  - `npm --prefix web/app run smoke:studio`
- 结果文件：
  - `.tmp/studio-smoke/studio-smoke-result.json`
- 页面证据：
  - `.tmp/studio-smoke/logged-out-redirect.html`
  - `.tmp/studio-smoke/logged-in-studio.html`
  - `.tmp/studio-smoke/run-detail.html`
  - `.tmp/studio-smoke/artifact-detail.html`
  - `.tmp/studio-smoke/artifact-activity.html`

## 遗留问题

- smoke 依旧依赖本地运行栈健康；本次执行前曾因基础容器退出导致验证阻塞
- 下载仍只验证前端成功提示，没有验证实际下载文件内容
- 每次 smoke 都会向环境写入 feedback 和 revision 数据，后续可能需要周期性清理

## 上线建议 / 是否可发布

- 可以继续推进
- 本次改动只增强 smoke 脚本，不影响运行时代码路径
- 适合作为后续 Studio 视觉与交互迭代的最低回归保护网

## 后续待办

1. 视需要为 smoke 增加对最新 revision 出现在首页或 lineage 中的断言
2. 评估是否需要把 artifact 下载从“notice 成功”提升到“实际下载结果校验”
3. 同步更新 handoff / compass 文档，避免主线验证状态滞后

## 最终结论

Studio smoke 已从“页面可达验证”升级到“artifact 关键动作验证”。这补上了当前知识生成主链路最重要的一块自动化回归保护。
