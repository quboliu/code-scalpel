# 04 验证记录

## 文档信息

- Task ID: 202605280225-v14-4-puppeteer
- 需求标题: v1.4 #4 puppeteer 自动化截图归档
- 日期: 2026-05-28
- 负责人: Codex

## 1. 验证范围

- 新增截图脚本能在已运行 stack 上完成登录、项目发现、页面导航和截图。
- 输出目录包含 1 张项目列表截图和 7 张默认样例图谱截图。
- 每张 PNG 大于 30KB。
- 至少 2 张图谱截图确认已渲染节点。

## 2. 执行环境

- Frontend: `http://localhost:3000`
- API: `http://localhost:8080/api/v1`
- Browser: `/usr/bin/chromium`
- Puppeteer: 安装于 `scripts/node_modules`
- 输出目录: `docs/release/v1.3.1-screenshots/`

## 3. 实际验证步骤

| 步骤 | 命令/方式 | 结果 |
| --- | --- | --- |
| 登录 API 实测 | `curl ... /api/v1/auth/login` | HTTP 200，返回 `token` 和 `user`，token 长度 327 |
| 项目列表 API 实测 | `curl ... /api/v1/projects?page_size=100` | 返回 total 7，包含 7 个 default sample |
| localStorage key 验证 | 源码确认 + puppeteer `page.evaluate` 注入后输出 keys | key 为 `token`，浏览器输出 `graph-theme, locale, token` |
| 一键脚本运行 | `bash scripts/snapshot-samples.sh` | 最终版本成功退出，生成 8 张 PNG |
| PNG 数量与大小 | `find docs/release/v1.3.1-screenshots ...` | 8 张 PNG，全部大于 30KB |
| spot check | `view_image` 打开 `01-go-prometheus-graph.png` 和 `06-python-fastapi-graph.png` | 两张均可见图谱节点卡片和右侧统计 |

## 4. 脚本输出摘要

```text
[auth] logged in as admin@codescalpel.local; token length=327
[projects] fetched 7 projects (total=7)
[auth] injected localStorage.token; keys=graph-theme, locale, token
[shot] docs/release/v1.3.1-screenshots/00-projects-list.png (168KB)
[shot] docs/release/v1.3.1-screenshots/01-go-prometheus-graph.png (134KB, nodes=9)
[shot] docs/release/v1.3.1-screenshots/02-java-spring-core-graph.png (119KB, nodes=2)
[shot] docs/release/v1.3.1-screenshots/03-rust-tokio-graph.png (130KB, nodes=7)
[shot] docs/release/v1.3.1-screenshots/04-c-redis-graph.png (128KB, nodes=5)
[shot] docs/release/v1.3.1-screenshots/05-cpp-leveldb-graph.png (135KB, nodes=7)
[shot] docs/release/v1.3.1-screenshots/06-python-fastapi-graph.png (161KB, nodes=13)
[shot] docs/release/v1.3.1-screenshots/07-ts-zod-graph.png (138KB, nodes=8)
[verify] screenshots=8; all > 30720 bytes
[verify] spot checks=01-go-prometheus-graph.png:9 nodes, 02-java-spring-core-graph.png:2 nodes
```

## 5. PNG 文件大小

| 文件 | 大小 |
| --- | ---: |
| `00-projects-list.png` | 171880 bytes |
| `01-go-prometheus-graph.png` | 137670 bytes |
| `02-java-spring-core-graph.png` | 121435 bytes |
| `03-rust-tokio-graph.png` | 132937 bytes |
| `04-c-redis-graph.png` | 130687 bytes |
| `05-cpp-leveldb-graph.png` | 137907 bytes |
| `06-python-fastapi-graph.png` | 164765 bytes |
| `07-ts-zod-graph.png` | 141138 bytes |

## 6. 结论

- 构建/安装验证: 通过，`scripts/node_modules/puppeteer` 已安装。
- 冒烟验证: 通过，脚本完成 8 张截图。
- 症状级验证: 通过，图谱页 DOM 节点数量大于 0，spot check 图片可见节点卡片。
- 未执行项: 未做 git commit，符合用户要求。
