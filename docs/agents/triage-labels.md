# Triage 标签

skill 们在协议层使用五个 canonical triage 角色，本文件把这些角色映射到本仓库 issue tracker 实际使用的 label 字符串。

| Skill 中的角色      | 本仓库使用的 label  | 含义                            |
| ------------------- | ------------------- | ------------------------------- |
| `needs-triage`      | `needs-triage`      | 维护者需评估                    |
| `needs-info`        | `needs-info`        | 等待报告者补充信息              |
| `ready-for-agent`   | `ready-for-agent`   | 已完整规格化，可交给 AFK agent  |
| `ready-for-human`   | `ready-for-human`   | 需人工实现                      |
| `wontfix`           | `wontfix`           | 不予处理                        |

当 skill 提及某个角色（例如「打上 AFK-ready 的 triage 标签」），从右列取对应的字符串使用。

> **注意**：截至 2026-05-17，远端 GitHub 仓库仅存在 `wontfix` 标签，其余四个尚未创建。首次使用前需执行：
>
> ```bash
> gh label create needs-triage    --description "维护者需评估" --color FBCA04
> gh label create needs-info      --description "等待报告者补充信息" --color FEF2C0
> gh label create ready-for-agent --description "可交给 AFK agent" --color 0E8A16
> gh label create ready-for-human --description "需人工实现" --color 1D76DB
> ```

如需更换 label 字符串，请同步修改右列。
