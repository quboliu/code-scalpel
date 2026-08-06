# 方案设计

## 候选方案

### 方案 A：仓库内软链到外部目录

优点：本地路径看起来兼容旧代码。

缺点：Docker bind mount 进入容器后，软链目标是宿主机路径，容器内无法稳定解析。该方案不采用。

### 方案 B：外部目录 + compose 嵌套 bind mount + manifest

优点：

- 真实大数据离开仓库。
- 容器通过显式 bind mount 获得真实目录，不依赖软链。
- manifest 成为可审计、可提交、可 review 的项目清单。
- 保留 `CS_SEED_ASSETS_DIR=/app/seed-assets` 的应用侧路径，不扩大运行时语义。

缺点：compose 需要新增一个 host path 配置项。

最终采用方案 B。

## 目录规划

```text
/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/
  codesets/
    <repo-folder>/
      ...

code-scalpel/
  seed-assets/
    codesets.manifest
    codesets/
      .gitignore
    articles/
    diagrams/
    skills/
```

## manifest 规则

- 文件：`seed-assets/codesets.manifest`
- 一行一个 codeset 目录名。
- 空行和 `#` 注释忽略。
- 每个条目只能是 `codesets/` 下的直接子目录名，不允许绝对路径或跨目录路径。
- manifest 存在时，seed 只导入 manifest 中列出的项目。
- manifest 不存在时，保留旧的目录扫描逻辑作为兼容路径。

## Compose 挂载

- `../seed-assets:/app/seed-assets:ro` 继续提供 manifest 和其它 seed 资产。
- `${CS_SEED_CODESETS_HOST_DIR:-../../../../Data/code-scalpel-seed-assets/codesets}:/app/seed-assets/codesets:ro` 覆盖容器内 codesets 子目录。

## 回滚

- 将 codeset 项目目录移回仓库内 `seed-assets/codesets/`。
- 移除新增 compose 子目录挂载。
- 保留或删除 manifest 均可，代码在 manifest 缺失时仍能目录扫描。
