# 04 部署与验证

## 文档信息

- Task ID: 202606192254-ua-cards-current-view-export
- 需求标题: UA Cards current-view source-aware 导出
- 日期: 2026-06-19
- 执行人: Worker C / Codex
- 部署环境: 本地 worktree；未部署

## 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| TypeScript 全量检查 | `npx tsc --noEmit --pretty false` | 未通过 | 失败点在既有测试夹具：`ua-cards-domain-mode.test.ts` / `ua-cards-mobile-controls.test.tsx` 的 `nodeKinds` 缺 `portal/container`，`ua-cards-filter-summary.test.ts` 的 `CardsGraphModel` mock 不完整；非本切片引入 |
| Diff 格式检查 | `git diff --check` | 通过 | 无 whitespace 问题 |

## 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards export focused tests | `npx vitest run src/__tests__/codesets/ua-cards-export-menu.test.ts` | 通过 | 1 个文件、11 个测试通过 |

## 集成 / 冒烟

| 场景 | 结果 | 备注 |
| --- | --- | --- |
| 部署 | 未执行 | 用户明确要求不部署 |
| compose | 未执行 | 用户明确要求不跑 compose |
| 移动端专项 | 未执行 | 用户明确移动端不做 |

## 验证结论

本切片的 focused export tests 已通过，覆盖 source-aware JSON、Domain fail-closed、Knowledge / Domain SVG 不 fallback structural。全量 `tsc --noEmit` 存在既有测试夹具类型问题，已记录为非本任务阻塞。未部署、未 push、未跑 compose。
