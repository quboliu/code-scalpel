# 02 现状分析

## 文档信息

- Task ID: 202607022217-clone-open-source-databases
- 需求标题: 汇总开源数据库清单并逐个获取到 seed-assets/codesets
- 日期: 2026-07-02
- 负责人: Codex

## 1. 当前实现位置

- 当前工作目录: `seed-assets/`
- 仓库根目录: `code-scalpel/`
- 当前 `seed-assets/` 已有内容: `README.md`、`articles/`、`codesets/`、`diagrams/`、`skills/`
- `seed-assets/codesets/` 原先仅有 `.gitkeep`。
- 用户已明确要求所有下载源码放入 `seed-assets/codesets/`。

## 2. 关键路径

1. 固定清单与 clone URL。
2. 探测远端 URL 可达性。
3. 在 `seed-assets/` 生成 Markdown 清单。
4. 按清单逐项获取源码到 `seed-assets/codesets/`。
5. 校验每个源码目录存在；Git 获取项记录实际 HEAD。

## 3. 调用链与依赖

- 本任务不涉及应用运行时调用链。
- 外部依赖为 GitHub、Gitee 远端仓库。
- `openGauss` 与 `openEuler` 使用 Gitee 官方组织仓库；其他项目优先使用 GitHub 官方或事实标准仓库。
- TiDB 是多仓库生态，已补充 TiKV、PD、TiFlash、TiFlow/TiCDC、TiDB Operator 作为核心组件源码。

## 4. 已知问题

- `openEuler` 是操作系统，不是数据库；保留该条目是因为前序清单提到它，且用户要求汇总两份清单。
- `MongoDB` 与 `SurrealDB` 存在许可证或开源定义边界，Markdown 中需要明确提醒。
- 大型 C/C++、Java、Rust 仓库即使浅克隆仍可能较大；TiKV、TiFlash 属于后置大型队列。

## 5. 影响上下游

- 对当前业务代码无影响。
- 会在 `seed-assets/codesets/` 下新增大量外部源码目录。
- 通过 Git 获取的目录含独立 `.git`，不应自动视作当前仓库子模块提交。

## 6. 现状结论

目录状态允许实施。远端 URL 已通过 `git ls-remote --heads` 预探测，27 个目标均可达。
