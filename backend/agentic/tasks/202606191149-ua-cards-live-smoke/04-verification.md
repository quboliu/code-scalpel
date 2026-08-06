# 04 验证记录

## 1. 验证计划

- `node --check scripts/verify-ua-cards-parity.cjs`
- `node scripts/verify-ua-cards-parity.cjs --help`
- `CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 CS_CODESET_ID=dry-run node scripts/verify-ua-cards-parity.cjs --dry-run`
- 如本机 live 环境和凭证可用，执行真实 smoke。

## 2. 实际验证结果

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 静态语法 | `node --check scripts/verify-ua-cards-parity.cjs` | 通过 |
| CLI help | `node scripts/verify-ua-cards-parity.cjs --help` | 通过；只输出用法，不加载 Puppeteer，不打印敏感值 |
| Dry-run | `CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 CS_CODESET_ID=dry-run node scripts/verify-ua-cards-parity.cjs --dry-run` | 通过；输出脱敏 JSON 配置摘要和 Puppeteer 依赖路径提示 |

## 3. 未执行项

- 未执行完整 live smoke：当前 worktree 没有 `scripts/node_modules` 或 `web/app/node_modules`，dry-run 也显示 Puppeteer 依赖路径均不存在。
- 未执行完整 live smoke：本轮没有可用的 `CS_EMAIL`/`CS_PASSWORD` 或 `CS_TOKEN`，且不能把凭证写死或落盘。
- 未启动或部署 3000/8080 服务；本任务不触碰 Docker/部署栈。

## 4. 结论

脚本的静态语法、帮助输出和 dry-run 校验已通过。真实 Cards UA 冒烟需要在部署后提供 live 前端/API、Puppeteer 依赖、登录凭证和合适 codeset；脚本会在真实运行时以 JSON 摘要报告症状级检查结果，并在失败或 console/page error 时退出非零。
