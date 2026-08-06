# 交付总结（S 级摘要）

## 任务信息

- Task ID: 202605250320-skills-namespace-disclaimer
- 日期: 2026-05-25
- 任务级别: S

## 改了什么

3 个活文档各加一段明示 `skills/` 是产品 surface 不是 dev-agent skill：

| 文件 | 位置 | 行数 |
| --- | --- | --- |
| `CLAUDE.md` | 适用范围 ↔ 任务分级 之间新增 `## 关于 skills/ 目录的语义（agent 必读）` | +14 |
| `AGENTS.md` | 同 CLAUDE.md 同位置 | +14 |
| `README.md` | 4 节 "术语与命名" 末尾追加 1 个 bullet，指向 CLAUDE.md | +1 |

## 验收

| VC | 结果 |
| --- | --- |
| VC1: 3 文档都有说明 | ✅ |
| VC2: 路由漂移 0 mismatch | ✅ |
| VC3: 净增 < 30 行 | ✅ 29 行 |

## 不在范围

档 2（在 SKILL.md frontmatter 加 `target: codescalpel-harness` 字段，由
`internal/bootstrap/skill_md.go` 校验拒绝非本项目 skill）—— 等下次升级
SKILL.md schema 时顺手做。

档 3（完整 OpenClaw 风格 precedence + allowBundled）—— 等真有 dev/产品
双 skill 写入需求再考虑。
