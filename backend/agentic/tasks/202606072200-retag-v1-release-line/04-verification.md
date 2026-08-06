# 验证记录

## 本地验证

本地 tag 重排后，`git tag --sort=version:refname` 显示：

```text
backup-202603201945-pre-push
milestone/homepage-volume-perspective
v0.1.0
v0.2.1
v0.3.0
v0.4.0
v0.4.1
v1.0.0
```

旧 tag 本地验证均不存在：

```text
missing v1.0
missing v1.1.0-p1
missing v1.2.0-mvp
missing v1.3.0
missing v1.3.1
missing v19-volume-perspective
```

新 tag 指向验证：

| 新 tag | 指向提交 |
| --- | --- |
| `v0.1.0` | `b703552fb85bee39293ec86ed0f017866d640def` |
| `v0.2.1` | `0a7384a4cde5b7c8d8ff3bc15a5365bb4c7741dd` |
| `v0.3.0` | `1ec09cfce8ba16b7a2206fe2170c871043d2de8c` |
| `v0.4.0` | `fc27eab70fe8cbe4e06d32aa4022848b63c02c1d` |
| `v0.4.1` | `8120da863082ffed485e6857c93e08f35835bf1b` |
| `milestone/homepage-volume-perspective` | `66d4a589f77ac7d38ff7328cee8a514bd989ab0e` |
| `v1.0.0` | `0000acfdd033213f216e730dac079096b2edd7aa` |

本地 `main`、`release/1.x`、`v1.0.0` 最终均指向：

```text
0000acfdd033213f216e730dac079096b2edd7aa
```

`release/1.x` 已设置为跟踪 `origin/release/1.x`。

## 远端验证

远端删除旧 tag 成功：

```text
v1.0
v1.3.0
v1.3.1
```

远端新 tag 推送成功：

```text
v0.1.0
v0.2.1
v0.3.0
v0.4.0
v0.4.1
milestone/homepage-volume-perspective
v1.0.0
```

远端旧 tag 查询结果：

```text
remote_missing v1.0
remote_missing v1.1.0-p1
remote_missing v1.2.0-mvp
remote_missing v1.3.0
remote_missing v1.3.1
remote_missing v19-volume-perspective
```

远端新 tag 查询结果：

```text
remote_exists v0.1.0
remote_exists v0.2.1
remote_exists v0.3.0
remote_exists v0.4.0
remote_exists v0.4.1
remote_exists milestone/homepage-volume-perspective
remote_exists v1.0.0
```

远端 `main` 与 `release/1.x` 均指向：

```text
0000acfdd033213f216e730dac079096b2edd7aa
```

## 注意事项

推送时 GitHub 返回：

```text
This repository moved. Please use the new location:
git@github.com:quboliu/code-scalpel.git
```

该提示不影响本次 push，所有远端 tag 与分支操作均已成功。后续可以考虑更新 `origin` URL，避免持续出现迁移提示。

## 结论

本次版本重排、`v1.0.0` 发布 tag、`release/1.x` 维护分支和远端同步均已验证通过。
