# 部署与验证

## 文档信息

- Task ID: 202605241306-cn-nav-font-implementation
- 日期: 2026-05-24

## 构建检查

- 命令：`npm run build`
- 目录：`web/app`
- 结果：通过。
- 说明：第一次构建在初版 class 下通过；修正 `[font-family:var(--font-nav)]` 后再次构建也通过。

## 依赖验证

- 命令：`npm ls @fontsource/noto-sans-sc`
- 结果：`@fontsource/noto-sans-sc@5.2.9` 已安装。

## 部署验证

- 命令：`docker compose -f deployments/docker-compose.yml build frontend`
- 结果：通过。
- 说明：Docker 内 `npm ci` 出现既有 Node engine 与 audit 警告，但构建完成。

- 命令：`docker compose -f deployments/docker-compose.yml up -d --no-deps --force-recreate frontend`
- 结果：通过，`codescalpel-frontend` 已重建并启动。

- 命令：`docker compose -f deployments/docker-compose.yml ps frontend`
- 结果：frontend 为 Up。

- 命令：`curl -I --max-time 10 http://192.168.67.3:3000/skills`
- 结果：HTTP 200。

## 症状级验证

使用 Chromium + Puppeteer 访问 `/skills`，设置中文 locale，读取顶部导航 `SKILL集` 的 computed style，并截图。

最终 computed style：

```json
{
  "text": "SKILL集",
  "fontFamily": "\"Source Sans Pro\", \"Noto Sans SC\", \"PingFang SC\", \"Microsoft YaHei\", ui-sans-serif, system-ui, sans-serif",
  "fontSize": "14px",
  "fontWeight": "500",
  "lineHeight": "20px",
  "letterSpacing": "normal",
  "loadedNotoWeights": ["400", "500", "600"]
}
```

说明：

- `font-family` 已包含并优先使用 `Noto Sans SC` 承接中文。
- `font-size` 已从 15px 调整为 14px。
- `line-height` 已从 24px 调整为 20px。
- `font-weight` 保持 500。
- `letter-spacing: normal` 对当前导航等效于 0 额外字距。
- `Noto Sans SC` 的 400、500、600 字重已加载。

截图证据：

- `tasks/202605241306-cn-nav-font-implementation/skills-nav-noto-sans-sc-final.png`
- `tasks/202605241306-cn-nav-font-implementation/computed-style-verification-final.json`

## 已知警告

- `npm install` 和 Docker 内 `npm ci` 均报告既有 audit 警告：28 个漏洞。
- Docker 内 `npm ci` 报告若干依赖要求 Node 20+ 的 engine 警告；本次构建仍通过，未在本任务中处理依赖升级。

## 未执行项

- 未运行全量 Vitest。原因：本次是顶部导航字体和依赖引入改动，核心风险通过生产构建、Docker 构建、真实部署、computed style 和截图验证覆盖。
