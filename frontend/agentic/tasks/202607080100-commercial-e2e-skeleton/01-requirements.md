# 01 需求 — commercial-e2e-skeleton

## 背景

根整改计划 TODO-004 要求建立最小全栈验证骨架，覆盖后续 Market、Studio、legacy alias、会话安全改造中最容易出现“构建通过但用户路径坏掉”的红线。

## 范围

- 新增 Playwright e2e spec，打真实前端 endpoint 和同源 `/api/v1` 后端。
- 覆盖 Market doc owner、Market fork/reference affordance、Studio shell、Studio Space deep link、legacy `/workbench` alias。
- 测试默认读路径为主，不点击 fork/reference 写动作，不污染真实部署数据。
- 为测试加稳定 `data-testid` / `data-*` 接缝，不改变可见 UI。

## 不做

- 不重写 Market actions/capabilities 合同；该项留给 TODO-005。
- 不新建真实数据；部署环境缺少必要 Market/Space ground truth 时 fail closed。
- 不改前端现有未提交的依赖、OpenAPI、CLAUDE.md 变更。
