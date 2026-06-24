# 部署与验证

## 文档信息

- Task ID: `202605222324-profile-card-outline-refine`
- 日期: 2026-05-22

## 构建与检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 补丁空白检查 | `git diff --check` | ✅ 通过 |
| 前端生产构建 | `npm run build` | ✅ 通过 |

本次只修改 Profile Card Outline 样式，没有新增可单测 helper，未新增单元测试。

## Docker 部署

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

结果：

- ✅ `codescalpel-frontend` 已重新构建并启动在 `3000`。
- ✅ `codescalpel-server` 因 compose 依赖被重建/重启，服务启动正常。
- ✅ `curl` 访问目标页面返回 `200`。

## 浏览器症状级验证

目标页面：

```text
http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
```

使用 Chromium/Puppeteer 验证结果：

| 项目 | 结果 |
| --- | --- |
| 目标 URL | ✅ 保持在项目详情页 |
| Profile Card 标题 | ✅ 存在 |
| Outline | ✅ 存在 |
| 第一个 active Outline 文本 | `Gin Web Framework 深度画像分析报告` |
| active 项 `border-left-width` | ✅ `0px` |
| active 项 class 是否包含 `border-l-2` | ✅ `false` |
| active 项 class 是否包含 `border-primary` | ✅ `false` |
| active 项是否使用细 ring | ✅ `true` |
| Console 错误 | ✅ `0` |

截图文件：

```text
/tmp/profile-card-outline-refine-desktop.png
```

## 验证中的问题和处理

1. 第一次浏览器脚本在仓库根目录执行，找不到 `puppeteer`，改为使用前端依赖中的 `puppeteer-core`。
2. 第二次脚本使用了旧的 `auth_token` key，被重定向到登录页；确认当前 API 读取 `localStorage.token` 后，改为同时写入 `token` 和 `auth_token`。
3. 第三次脚本只等待中文 `aria-label="大纲"`，在语言差异下可能超时；最终脚本兼容 `大纲` 和 `Outline`。

## 结论

回退和 Outline 微调均已验证通过。旧版 Profile Card 结构已恢复，黄色左侧 active 边框已移除，Outline 当前定位仍清晰可识别。
