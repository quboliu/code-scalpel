# 现状分析

## 当前分支

当前工作分支是 `main`，本地 `main` 与 `origin/main` 无 ahead/behind。当前 `main` 最新提交：

```text
0000acfdd033213f216e730dac079096b2edd7aa
0000acfd
2026-06-07 07:21:49 -0400
docs(homepage): 落盘首页颠覆性重设计任务交付 + v1–v5 设计稿 mockups + UI 复刻经验
```

## 当前本地 tag

```text
backup-202603201945-pre-push
v1.0
v1.1.0-p1
v1.2.0-mvp
v1.3.0
v1.3.1
v19-volume-perspective
```

## 当前远端 tag

远端 `origin` 当前存在的旧发布 tag：

```text
v1.0
v1.3.0
v1.3.1
```

`v1.1.0-p1`、`v1.2.0-mvp` 与 `v19-volume-perspective` 当前只存在于本地。

## 旧 tag 到提交映射

| 旧 tag | 目标提交 |
| --- | --- |
| `v1.0` | `b703552fb85bee39293ec86ed0f017866d640def` |
| `v1.1.0-p1` | `0a7384a4cde5b7c8d8ff3bc15a5365bb4c7741dd` |
| `v1.2.0-mvp` | `1ec09cfce8ba16b7a2206fe2170c871043d2de8c` |
| `v1.3.0` | `fc27eab70fe8cbe4e06d32aa4022848b63c02c1d` |
| `v1.3.1` | `8120da863082ffed485e6857c93e08f35835bf1b` |
| `v19-volume-perspective` | `66d4a589f77ac7d38ff7328cee8a514bd989ab0e` |

## 已知问题

- 旧 tag 把开发期里程碑占在 `v1.x` 命名空间，和“当前 `main` 作为首个正式 `v1.0.0`”的语义冲突。
- `v1.1.0-p1`、`v1.2.0-mvp` 不是标准 SemVer 正式发布命名。
- `v19-volume-perspective` 是设计里程碑，不应使用 `v` 开头的正式版本格式。

## 上下游影响

- 对本地和远端 Git 引用有影响。
- 对业务代码、数据库、服务运行无直接影响。
- 对未来发布流程有正向影响：`release/1.x` 负责 `v1` 补丁，`main` 可进入 `v2` 开发。
