# Triage 标签映射

工程技能使用五个 canonical triage role。下表映射到 `quboliu/code-scalpel` 的实际 GitHub 标签；名称、颜色与描述已于 2026-08-13 从远端回查。

| Canonical role | 远端标签 | 颜色 | 含义 |
| --- | --- | --- | --- |
| `needs-triage` | `needs-triage` | `FBCA04` | 等待维护者评估有效性、范围与下一步 |
| `needs-info` | `needs-info` | `D4C5F9` | 资料不足，等待报告者补充 |
| `ready-for-agent` | `ready-for-agent` | `0E8A16` | 规格与验收完整，AFK agent 无需额外背景即可实施 |
| `ready-for-human` | `ready-for-human` | `1D76DB` | 需要人工判断、权限、协调或实施 |
| `wontfix` | `wontfix` | `FFFFFF` | 已决定不处理，通常配合关闭 Issue |

`bug`、`enhancement` 等标签表达 Issue **是什么**；上述 triage 标签表达 Issue **当前由谁、以什么前提继续推进**。两类标签可同时使用。

技能提到某个 role 时，必须使用上表对应的实际标签；不得另创同义标签。日后如调整远端词汇，先核对远端，再同步修改本表。
