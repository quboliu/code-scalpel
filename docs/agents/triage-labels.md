# Triage 标签映射

本仓库 triage 状态机的五个角色与 GitHub 标签字符串的对应关系。`triage` 技能依据此表来读写实际标签。

| 技能中的角色      | 本仓库标签字符串    | 含义                                  |
| ------------- | --------------- | ----------------------------------- |
| `needs-triage`    | `needs-triage`     | maintainer 需评估议题                  |
| `needs-info`      | `needs-info`       | 等待提交者补充信息                       |
| `ready-for-agent` | `ready-for-agent`  | 已完整规约，AFK agent 可接手           |
| `ready-for-human` | `ready-for-human`  | 需人类实施                              |
| `wontfix`         | `wontfix`          | 不会处理                                |

技能提到某个角色时（例如"打上 AFK-ready triage 标签"），按右列字符串调用 `gh issue edit --add-label`。

## 标签当前状态

截至本文档落盘时，远端仓库 `quboliu/code-scalpel` 已存在 `wontfix`（GitHub 默认）。其它四个标签**尚未创建**，首次使用时需通过 GitHub Web UI 或下列命令补齐：

```bash
gh label create needs-triage    --description "Maintainer needs to evaluate" --color FBCA04
gh label create needs-info      --description "Waiting on reporter for more info" --color D4C5F9
gh label create ready-for-agent --description "Fully specified, AFK agent can pick up" --color 0E8A16
gh label create ready-for-human --description "Requires human implementation" --color 1D76DB
```

颜色仅为建议，可按团队偏好调整。

## 修改本映射

如未来切换标签命名（例如改用 `bug:triage` 而非 `needs-triage`），仅需编辑本表右列，无需改技能本身。
