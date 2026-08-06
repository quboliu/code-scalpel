# 04 验证记录

## 静态检查

- `git diff --check`
  - 结果：通过。

## 前端单测

- `npm run test -- ua-cards-model geojson-api`
  - 工作目录：`web/app`
  - 结果：通过，2 个测试文件、2 个测试通过。

## 前端构建

- `NEXT_TELEMETRY_DISABLED=1 npm run build`
  - 工作目录：`web/app`
  - 结果：通过。
  - 备注：构建期间仅出现仓库既有 lint warning，未发现本任务新增阻塞错误。

## Docker 部署

- `docker compose -f deployments/docker-compose.yml build frontend`
  - 结果：通过，生成 `code-scalpel:latest`。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
  - 结果：通过，`codescalpel-frontend` 已重建并启动。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：HTTP 200。

## 真实浏览器验证

使用 `frontend-verify` Puppeteer harness 访问真实部署的 `http://192.168.67.3:3000`。

验证路径：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 设置中文和 dark theme。
3. 点击 `Shared Packages` layer 两次，进入 layer 内包视图。
4. 点击 `pkg/exporter` package。
5. 打开侧栏 `轨迹` tab。
6. 断言轨迹至少包含 `pkg/exporter` 和 `Shared Packages`。
7. 点击第一条轨迹，断言自动回到 `信息` tab。
8. 再次打开 `轨迹` tab，点击清空，断言出现空状态。
9. 截图保存到 `/tmp/ua-cards-reading-trail.png`。
10. 切回 `view=map`，断言页面正常加载。

结果：

- 通过。
- 轨迹断言输出：`trailCount=2`，包含 `pkg/exporter` 和 `Shared Packages`。
- Console error：0。

## 过程中发现并处理的验证问题

- 第一次 Puppeteer 脚本登录前失败，原因是临时脚本内变量名触发 Node/undici URL 解析异常；已改用不冲突变量名并显式调用 `withPage({ auth: true }, fn)`。
- 第二次验证只得到 1 条轨迹，根因是脚本只点击了一次 layer；当前 Cards 交互中 layer 第一次点击表现为选中/聚焦，第二次点击进入层内包。修正脚本为双击 layer 后再点击 package，最终验证通过。
