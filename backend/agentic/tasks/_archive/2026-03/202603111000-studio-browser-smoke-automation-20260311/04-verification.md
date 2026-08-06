# 202603111000-studio-browser-smoke-automation-20260311 验证说明

## 构建/编译检查

- `npm --prefix web/app run build` 通过。

## 单元测试

- 本次未新增单元测试。

## 集成测试

- 通过浏览器级 smoke 脚本执行 Studio 页面集成验证：
  - `npm --prefix web/app run smoke:studio`

## 核心场景冒烟验证

- 已覆盖以下场景：
  - 未登录用户深链接访问 Studio，被重定向到 `/login`
  - 已登录用户深链接访问 Studio，正常停留在工作台页面
  - Studio 页面关键区块可见：模板、修订链路、执行步骤快照
  - 生成本地 HTML 与 JSON 证据文件

## 部署步骤记录

1. 保持本地 `frontend` 与 `server` 服务运行
2. 执行 `npm --prefix web/app run build`
3. 执行 `npm --prefix web/app run smoke:studio`
4. 检查 `.tmp/studio-smoke` 输出结果

## 实际验证结果记录

### 1. build 结果

- `next build` 成功
- `/projects/[id]/studio` 页面构建正常

### 2. smoke 结果

脚本输出：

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
      "final_url": "http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742/studio"
    }
  }
}
```

### 3. 证据文件

- `.tmp/studio-smoke/studio-smoke-result.json`
- `.tmp/studio-smoke/logged-out-redirect.html`
- `.tmp/studio-smoke/logged-in-studio.html`

### 4. 命令入口

- 标准执行命令：
  - `npm --prefix web/app run smoke:studio`

### 5. 可配置参数

脚本支持以下环境变量：

- `STUDIO_SMOKE_BASE_URL`
- `STUDIO_SMOKE_PROJECT_ID`
- `STUDIO_SMOKE_EMAIL`
- `STUDIO_SMOKE_PASSWORD`
- `STUDIO_SMOKE_CHROMIUM_BIN`
- `STUDIO_SMOKE_BROWSER_PORT`

## 风险与替代验证

- 若当前环境缺少 Chromium，可通过环境变量指定浏览器路径，否则脚本无法执行
- 当前 smoke 仍聚焦最关键路径，未覆盖 report/activity 标签的细粒度断言
