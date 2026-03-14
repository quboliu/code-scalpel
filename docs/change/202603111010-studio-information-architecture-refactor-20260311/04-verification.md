# 202603111010-studio-information-architecture-refactor-20260311 验证说明

## 构建/编译检查

- `npm --prefix web/app run build` 通过。
- 新增页面路由均成功参与构建：
  - `/projects/[id]/studio`
  - `/projects/[id]/studio/runs/[runId]`
  - `/projects/[id]/studio/artifacts/[artifactId]`

## 单元测试

- 本次未新增单元测试。

## 集成测试

- 通过浏览器 smoke 执行了多页级前端集成验证：
  - `npm --prefix web/app run smoke:studio`
- 同时重建并启动了新 frontend 容器：
  - `docker compose -f deployments/docker-compose.yml up -d --build frontend`

## 核心场景冒烟验证

- 已完成以下场景：
  - 已登录深链接进入新的 Studio 首页
  - 新首页展示模板快照、最近运行、最近产物与最近运行步骤
  - 从首页进入 run 详情页
  - 从首页进入 artifact 详情页
  - artifact 详情页展示 content / report / activity / lineage
  - 未登录深链接访问 Studio 仍被拦截到登录页

## 部署步骤记录

1. 本地修改 Studio 页面结构与 smoke 脚本
2. 执行 `npm --prefix web/app run build`
3. 执行 `docker compose -f deployments/docker-compose.yml up -d --build frontend`
4. 执行 `npm --prefix web/app run smoke:studio`
5. 检查 `.tmp/studio-smoke` 中的新页面证据
6. 手工对照新首页与详情页的路由结构与数据展示

## 实际验证结果记录

### 1. 构建结果

- `next build` 成功
- 首页体积明显缩小：
  - `/projects/[id]/studio` 构建尺寸约 `3.82 kB`
- 新增详情页分别独立构建：
  - `/studio/runs/[runId]` 约 `1.77 kB`
  - `/studio/artifacts/[artifactId]` 约 `3.46 kB`

### 2. 浏览器 smoke 结果

增强后的 smoke 输出：

```json
{
  "passed": true,
  "scenarios": {
    "logged_out_redirect": {
      "passed": true,
      "final_url": "http://localhost:3000/login"
    },
    "logged_in_deeplink": {
      "passed": true,
      "final_url": "http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742/studio",
      "detail_pages": {
        "run_detail": {
          "passed": true,
          "final_url": "http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742/studio/runs/a80da2d1-c9f6-4678-bdb2-e63b4e01ec69"
        },
        "artifact_detail": {
          "passed": true,
          "final_url": "http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742/studio/artifacts/e62630e1-00ee-4fab-8961-54200df4dd8a"
        }
      }
    }
  }
}
```

### 3. 页面结构验证

- 新首页保留：
  - 输入编排
  - 模板快照
  - 最近运行入口
  - 最近产物入口
  - 最近运行步骤
- run 详情页独立承载：
  - run metadata
  - request payload
  - workflow
  - run 关联产物
- artifact 详情页独立承载：
  - content
  - report
  - activity
  - lineage

### 4. 证据文件

- `.tmp/studio-smoke/logged-in-studio.html`
- `.tmp/studio-smoke/run-detail.html`
- `.tmp/studio-smoke/artifact-detail.html`
- `.tmp/studio-smoke/studio-smoke-result.json`

## 风险与替代验证

- 若浏览器 smoke 无法覆盖新详情页，需要补充手工页面验证作为替代证据
- 当前 smoke 已覆盖首页、run 详情和 artifact 详情的基础可达性，但还未覆盖详情页中的所有按钮交互
