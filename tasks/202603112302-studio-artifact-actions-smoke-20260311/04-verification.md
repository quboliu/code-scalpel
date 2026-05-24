# 验证说明：202603112302-studio-artifact-actions-smoke-20260311

## 验证范围

本次验证目标：

- 确认前端构建未回退
- 确认 Studio 浏览器 smoke 仍可执行
- 确认 artifact 详情页关键动作都被真实触发并通过

## 已执行命令

### 1. 脚本语法检查

```bash
node --check scripts/studio-browser-smoke.mjs
```

结果：

- 通过

### 2. 前端构建检查

```bash
npm --prefix web/app run build
```

结果：

- 通过
- `build` 输出包含：
  - `/projects/[id]/studio`
  - `/projects/[id]/studio/runs/[runId]`
  - `/projects/[id]/studio/artifacts/[artifactId]`

### 3. Studio 浏览器 smoke

```bash
npm --prefix web/app run smoke:studio
```

结果：

- 最终通过
- `passed: true`

## 运行时阻塞与处理

首次 smoke 失败，原因不是脚本逻辑，而是本地运行栈异常：

- `codescalpel-postgres`
- `codescalpel-neo4j`
- `codescalpel-minio`

此前均已退出，导致：

- `codescalpel-server`
- `codescalpel-worker`
- `codescalpel-generation-worker`

持续重启，并报错：

- `lookup postgres on 127.0.0.11:53: no such host`

处理动作：

```bash
docker compose -f deployments/docker-compose.yml up -d postgres neo4j minio minio-init server worker worker-java-runtime worker-rust-runtime generation-worker frontend
docker restart codescalpel-server codescalpel-worker codescalpel-worker-java codescalpel-worker-rust codescalpel-generation-worker
```

恢复后确认：

- `docker ps` 中 `codescalpel-server`、`codescalpel-worker`、`codescalpel-generation-worker` 均为 `Up`
- `curl http://localhost:8080/health` 返回 `200`

## smoke 实际结果

### 场景 1：未登录深链接拦截

- 通过
- 最终地址：`http://localhost:3000/login`

### 场景 2：已登录 Studio 主链路

- 通过
- 最终地址：`http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742/studio`

### 场景 3：run 详情页

- 通过
- 结果页面：
  - `/projects/96eab938-68c1-464a-a415-389cb6777742/studio/runs/a80da2d1-c9f6-4678-bdb2-e63b4e01ec69`

### 场景 4：artifact 详情页关键动作

- 通过
- 结果页面：
  - `/projects/96eab938-68c1-464a-a415-389cb6777742/studio/artifacts/e62630e1-00ee-4fab-8961-54200df4dd8a`

动作级结果：

- `activity_tab_opened: true`
- `feedback_submit: true`
- `revision_submit: true`
- `artifact_download: true`
- `report_download: true`

动作成功提示：

- `产物反馈已提交。`
- `修订运行已创建。`
- `已开始下载产物。`
- `已开始下载生成报告。`

## 验证证据

- 结果摘要：
  - `.tmp/studio-smoke/studio-smoke-result.json`
- 页面证据：
  - `.tmp/studio-smoke/logged-out-redirect.html`
  - `.tmp/studio-smoke/logged-in-studio.html`
  - `.tmp/studio-smoke/run-detail.html`
  - `.tmp/studio-smoke/artifact-detail.html`
  - `.tmp/studio-smoke/artifact-activity.html`

## 风险与限制

- 本次 smoke 会真实创建 feedback 与 revision 数据
- 下载动作以页面成功提示为证据，并未额外校验宿主文件系统中的下载文件
- 验证依赖本地已存在可访问的测试项目与 artifact 数据
