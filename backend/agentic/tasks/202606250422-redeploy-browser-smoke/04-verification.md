# 验证记录

## 待执行

- 重建 `server` / `frontend`
- 查看容器状态
- Puppeteer 浏览器冒烟
- `git diff --check`

## 实际结果

- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server frontend`：成功。
  - Compose 因依赖关系同时重建并重启了 `decompiler`。
  - 构建过程中出现 Node engine、`npm audit`、Next lint / React Hook warning；均为既有前端依赖与 lint 告警，本轮未处理。
- `docker compose -f deployments/docker-compose.yml ps server frontend decompiler`：成功。
  - `server`：Up，healthy，`0.0.0.0:8080->8080/tcp`。
  - `frontend`：Up，`0.0.0.0:3000->3000/tcp`。
  - `decompiler`：Up，healthy，`0.0.0.0:8090->8090/tcp`。
- `curl -fsS http://localhost:8080/health`：成功，返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `curl -fsSI http://localhost:3000`：成功，返回 HTTP 200。
- Puppeteer 首轮冒烟：页面加载和截图成功，但捕获 4 个 `ERR_NETWORK_CHANGED` console error，判断为容器刚重启后的网络瞬断，未作为通过结果。
- Puppeteer 复跑：通过，`CONSOLE_ERRORS: 0`。

## Puppeteer 覆盖页面

| 页面 | 结果 | 截图 |
| --- | --- | --- |
| `/` | 通过，正文非空，主区域宽 1500 | `/tmp/code-scalpel-redeploy-home-rerun.png` |
| `/workbench/doc` | 通过，正文非空，按钮 56 个，主区域 1500×855 | `/tmp/code-scalpel-redeploy-workbench-doc-rerun.png` |
| `/workbench/draw` | 通过，正文非空，按钮 66 个，主区域 1500×855 | `/tmp/code-scalpel-redeploy-workbench-draw-rerun.png` |
| `/codesets` | 通过，显示 8 个 codesets，主区域 1440×855 | `/tmp/code-scalpel-redeploy-codesets-rerun.png` |
| `/codesets/new` | 通过，新建表单正常渲染，主区域 1440×855 | `/tmp/code-scalpel-redeploy-codesets-new-rerun.png` |

## 截图抽查

已用图像查看工具抽查 `/workbench/doc`、`/workbench/draw`、`/codesets`、`/codesets/new`。页面不是空白页，主要布局、导航、表单、画布和文档内容均正常可见。

## 结论

最新 `1502dfad` 已重新构建进主栈，真实浏览器关键页面冒烟通过。构建告警与漏洞告警仍是既有问题，按用户决策暂不处理。
