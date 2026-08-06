# 04 验证记录

## 构建

- 命令：`NEXT_TELEMETRY_DISABLED=1 npm run build`
- 目录：`web/app`
- 结果：通过。
- 备注：仍有既有 React Hook / a11y / `img` lint warning，本次主题改造未新增构建失败。

## 补丁检查

- 命令：`git diff --check && git diff --stat`
- 结果：通过。
- 改动范围：主题 hook、主题菜单、shell/header/graph 调用链、命令 registry、locale、CSS 与任务文档。

## 部署

- 命令：`docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
- 结果：frontend 镜像构建成功，`codescalpel-frontend` 已重新创建并启动。
- 页面检查：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` 返回 `200`。

## 真实浏览器验证

- 工具：`frontend-verify` / Puppeteer，访问真实 `http://192.168.67.3:3000`。
- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 操作：
  - 打开 Cards theme menu。
  - 点击 `dark-ocean` preset。
  - 点击 `teal` accent。
  - 点击 `mono` heading font。
- DOM 结果：
  - preset 控件数量：`6`
  - accent 控件数量：`8`
  - heading font 控件数量：`3`
- 应用结果：
  - `data-theme="dark"`
  - `data-theme-preset="dark-ocean"`
  - `data-heading-font="mono"`
  - `--ua-root: #0a0e14`
  - `--ua-accent: #4aab9a`
  - localStorage：`{"presetId":"dark-ocean","accentId":"teal","headingFont":"mono"}`
- Console errors：`0`
- 截图：`/tmp/ua-cards-theme-engine.png`

## 结论

通过。Cards theme 已从三枚举菜单升级为 UA-like preset + accent + heading font 配置，并完成真实部署验证。
