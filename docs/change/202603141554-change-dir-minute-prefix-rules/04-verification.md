# 验证说明

## 验证范围

- `docs/change` 一级目录命名是否全部满足分钟级日期前缀规则。
- 仓库内是否仍残留旧目录名的显式路径引用。
- `AGENTS.md` 与 `CLAUDE.md` 是否已写入新规则。
- 重命名过程中引入的误替换是否已清理。

## 执行记录

### 1. 目录命名校验

执行命令：

```bash
find docs/change -maxdepth 1 -mindepth 1 -type d -printf '%f\n' | sort | awk 'BEGIN{ok=1} !/^[0-9]{12}-/{print; ok=0} END{if(ok) print "ALL_MATCH"}'
```

结果：

- 输出 `ALL_MATCH`
- 结论：`docs/change` 下全部一级目录均符合 `YYYYMMDDHHMM-` 前缀格式

### 2. 旧路径引用校验

执行脚本逻辑：

- 遍历当前所有 `docs/change/<新目录名>`
- 取原 slug
- 搜索仓库内是否仍存在 `docs/change/<旧slug>` 显式路径

结果：

- 输出 `NO_OLD_PATH_REFS`
- 结论：显式旧路径引用已清理完成

### 3. 规则文本校验

执行命令：

```bash
rg -n 'YYYYMMDDHHMM-<task-slug>|change 目录命名规则|task-id 必须满足 `YYYYMMDDHHMM-<task-slug>` 格式' AGENTS.md CLAUDE.md
```

结果：

- `AGENTS.md` 与 `CLAUDE.md` 均命中新规则文本
- 结论：规则已同步写入两份约束文档

### 4. 残留误替换校验

执行命令：

```bash
rg -n '[0-9]{12}-[0-9]{12}-|idx_template_versions202603100322' . --glob '!node_modules/**' --glob '!.git/**' --glob '!.tmp/**'
```

结果：

- 校验前发现 `_template` 误替换与双前缀问题
- 已通过定向修复与源码补丁清理
- 当前仅保留合法的新目录命名，不再存在上述误替换残留

## 构建与测试

- 构建/编译：未执行，本次仅涉及文档目录与规则文本，不涉及业务构建产物变更
- 单元测试：未执行，本次无业务逻辑改动
- 集成测试：不适用
- 冒烟验证：以目录命名扫描、路径引用扫描、规则文本扫描代替

## 实际结果

- 验证通过
- 已确认目录重命名生效、规则生效、旧路径引用已清除

## 风险与替代验证

- 风险：Git 将目录重命名展示为大量删除/新增，评审时需结合新旧目录名理解为重命名
- 替代验证：通过目录格式校验与旧路径扫描确认迁移结果，而非逐目录人工比对
