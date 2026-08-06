# 04 部署与验证

## 文档信息

- Task ID: 202605300428-doc-creation-draft-api
- 日期: 2026-05-30
- 执行人: Codex

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 单测 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 说明环境中 Go 版本 `go1.26.0`，`go test` 在该包通过 |
| 前端类型检查 | `npx -y tsc --project tsconfig.json --noEmit` | 通过 | `web/app/src/__tests__/tasks/services-i18n.test.tsx` 已补齐类型字段兼容性后通过 |
| 前端类型检查（单文件尝试） | `npx -y tsc --noEmit src/app/'(dashboard)'/workbench/doc/page.tsx` | 失败（命令缺少 Next 项目上下文） | 触发大量与 jsx/path 配置相关的非目标错误，不用于闭环判断 |
| 前端 lint | `npm -C web/app run -s lint` | 未完成（首次执行进入 ESLint 配置初始化交互） | 该环境下未提供标准 ESLint 配置，命令阻塞式提示 |
| Diff 检查 | `git diff --check` | 通过 | 本次修改未出现空白字符/换行污染 |

## 2. 冒烟验证

| 场景 | 结果 | 备注 |
| --- | --- | --- |
| 新 drafts 路径 | 通过 | 使用独立 `drawv3-smoke` 服务（端口 `8280`）运行 `scripts/doccreation-drafts-smoke.sh`，`/doc-creation/drafts` `GET=200`，`POST=201` |
| 旧 documents 路径 | 通过 | `/doc-creation/documents` 与新路径同服务双栈校验，兼容行为正常 |
| Health 检查 | 通过 | 独立实例 `GET http://127.0.0.1:8280/health` 返回 `healthy` |
| Workbench 页面 | 可达（前端端口 `3200`） | 独立服务启动后 `curl -I http://127.0.0.1:3200/workbench/doc` 返回 200 |

## 3. 验证结论

- 后端/前端迁移代码层已完成：`/doc-creation/drafts` 主路径已接入，Workbench 页面已切到 draft helper。
- 已新增冒烟脚本 `scripts/doccreation-drafts-smoke.sh`，在独立 `drawv3-smoke` 部署（`docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml`）下验证通过：
  - `GET /doc-creation/drafts` => 200
  - `GET /doc-creation/documents` => 200
  - `POST /doc-creation/drafts` => 201
  - `POST /doc-creation/documents` => 201
  - `GET /doc-creation/drafts`（创建后）=> 200
