# 04 部署与验证

## 文档信息

- Task ID: 202605300421-doc-creation-trace-evidence
- 日期: 2026-05-30
- 执行人: Codex

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端类型检查 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 通过 | 临时窄范围 tsconfig 只覆盖 Workbench Doc 页面和依赖类型，执行后已删除 |
| Diff 检查 | `git diff --check` | 通过 | 未发现空白字符或补丁格式问题 |

## 2. 冒烟验证

| 场景 | 结果 | 备注 |
| --- | --- | --- |
| Evidence 面板 | 通过 | Puppeteer 登录后创建文档、选择项目/文档模板/图表模板、生成 proposal，确认左侧展示 `证据与过程`、`项目证据`、`图表模板`、`project`、`document_template`、`diagram_set` 与模板名称 |

冒烟验证输出：

```json
{
  "planId": "60662dae-bc13-4a7d-894e-b913b3fec515",
  "proposalId": "0694c67c-327d-4cbe-9c8b-7c93e0b944d1",
  "template": "项目导读文档",
  "diagram": "基础流程（D2）",
  "screenshot": "/tmp/workbench-doc-trace-evidence.png"
}
```

## 3. 验证结论

- 本轮改动为前端展示增强，未改变后端 API 和数据库结构。
- 类型检查和 UI 冒烟均通过，能够在 proposal 生成后把项目来源、文档模板、图表模板和 evidence refs 以可读 trace 呈现给用户。
- 本轮未执行完整前端 lint；此前该仓库的 Next lint 命令存在交互式配置问题，本轮以窄范围 TypeScript 检查和真实页面冒烟覆盖主要风险。
