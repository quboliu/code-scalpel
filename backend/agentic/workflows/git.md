# Git 工作流操作手册

本手册记录 `code-scalpel` 仓库的本地路径规划与所有常见 Git 操作流程，作为日常开发的参考依据。所有命名与流程必须与 `CLAUDE.md` 中的工程纪律保持一致。

---

## 1. 仓库与本地路径规划

### 1.1 物理布局

```text
00-代码手术刀/
├── code-scalpel/           ← 主 worktree（始终位于 main 分支）
├── feat/                   ← 所有 feature 类分支
│   ├── drawing-agent/
│   ├── file-browser/
│   ├── graph-viz/
│   └── workbench/
├── fix/                    ← 所有 bugfix 类分支
├── exp/                    ← 实验性 / 探索性分支
├── test/                   ← 仅用于跑测试或验证的临时 worktree
└── release/                ← 发布分支
```

`feat/`、`fix/`、`exp/`、`test/`、`release/` 目录预先建好，即使暂时为空也不要删除，它们是分支命名空间的物理映射。

### 1.2 设计原则

- **路径即分支名**：磁盘路径与 git 分支命名空间一一对应。`feat/drawing-agent` 分支必须挂在 `feat/drawing-agent/` 目录。
- **主仓单独命名**：主 worktree 始终用项目名 `code-scalpel/`，不放进 `main/` 子目录。它是仓库本体，不是某条分支的副本。
- **类型子目录可扩展**：`feat/`、`fix/`、`exp/`、`release/` 是预留命名空间，按需创建即可，不要在根下平铺分散。
- **多级分支自然嵌套**：如出现 `feat/ui/redesign` 这种二级命名，对应 `feat/ui/redesign/` 目录即可。

### 1.3 命名规范

| 元素         | 格式                                  | 示例                                       |
| ------------ | ------------------------------------- | ------------------------------------------ |
| task-id      | `YYYYMMDDHHMM-<task-slug>`            | `202604121500-graph-viz-zoom-bug`          |
| 分支名       | `<type>/<task-slug>`                  | `feat/graph-viz-zoom`、`fix/login-401`     |
| 分支 type    | `feat`、`fix`、`exp`、`release`       | —                                          |
| commit type  | `feat`、`fix`、`refactor`、`docs`、`test`、`chore` | —                                |
| commit 格式  | 见第 4 节                             | —                                          |

---

## 2. 创建分支与 worktree

### 2.1 场景一：从 main 创建新 feature 分支

```bash
cd code-scalpel
git checkout main
git pull --rebase origin main           # 确保 main 与远端一致
git worktree add ../feat/<task-slug> -b feat/<task-slug>
```

`-b` 表示同时创建新分支并 checkout 到新 worktree。新建后该 worktree 即位于新分支上，main 仍停在 `code-scalpel/`。

### 2.2 场景二：从 main 创建 fix 分支

```bash
cd code-scalpel
git pull --rebase origin main
git worktree add ../fix/<task-slug> -b fix/<task-slug>
```

### 2.3 场景三：基于已有远端分支建立本地 worktree

适用于队友已经 push 了某个分支，本地想拉下来工作的场景。

```bash
cd code-scalpel
git fetch origin
git worktree add ../feat/<task-slug> feat/<task-slug>
```

无需 `-b`，git 会自动用同名远端分支建立本地分支并设置 upstream。

### 2.4 场景四：基于其他 feat 分支再开新分支

适用于某个特性还没合并，但要在它基础上继续开新功能。

```bash
cd code-scalpel
git fetch origin
git worktree add ../feat/<new-slug> -b feat/<new-slug> feat/<base-slug>
```

最后一个参数指定起点。

### 2.5 场景五：基于历史 commit 或 tag 创建分支

```bash
git worktree add ../fix/<task-slug> -b fix/<task-slug> <commit-sha-or-tag>
```

### 2.6 场景六：detached HEAD（只为查看某个历史状态）

```bash
git worktree add --detach ../tmp-inspect <commit-sha>
```

`--detach` 表示不创建分支，只是临时落地查看，用完直接 remove。

### 2.7 worktree 列表与状态查看

```bash
git worktree list                         # 列出所有 worktree
git worktree list --porcelain             # 机器可读格式
```

---

## 3. 日常开发与暂存

### 3.1 查看状态

```bash
git status -sb                            # 简洁状态
git diff                                  # 工作区与暂存区差异
git diff --staged                         # 暂存区与 HEAD 差异
git log --oneline -10                     # 最近 10 条提交
git log --oneline --graph --all -20       # 带图谱的全分支视图
```

### 3.2 暂存改动

```bash
git add <file>                            # 显式按文件暂存（推荐）
git add -p                                # 交互式按 hunk 暂存（推荐用于拆分提交）
git restore --staged <file>               # 取消暂存某文件
```

不推荐 `git add .` 或 `git add -A`，容易误带入 `.env`、临时文件、构建产物等。

### 3.3 临时存放未完成的改动（stash）

```bash
git stash push -m "<描述>"                # 暂存当前未提交改动
git stash push -u -m "<描述>"             # 同时暂存未追踪文件
git stash list                            # 查看 stash 列表
git stash show -p stash@{0}               # 查看具体内容
git stash pop                             # 弹出最近一次 stash
git stash apply stash@{1}                 # 应用指定 stash 但不删除
git stash drop stash@{0}                  # 删除指定 stash
```

stash 是本地状态，不会进入 git 历史。**不能用作长期备份**。

---

## 4. 提交工作流

### 4.1 Commit message 格式（强制）

```text
<type>(<scope>): <summary>

task: <task-id>
```

约束：

- `type`：仅可为 `feat`、`fix`、`refactor`、`docs`、`test`、`chore`
- `scope`：本次涉及的模块或主题，例如 `graph-viz`、`agents`、`backend`
- `summary`：简洁明确，单行不超过 72 字符
- `task: <task-id>` 必须存在，且与 `agentic/tasks/<task-id>/` 目录一致

示例：

```text
fix(graph-viz): resolve infinite re-render loop on zoom

task: 202604121500-graph-viz-zoom-bug
```

### 4.2 创建提交

```bash
git commit -m "feat(<scope>): <summary>

task: <task-id>"
```

或使用 HEREDOC（推荐，避免引号转义问题）：

```bash
git commit -m "$(cat <<'EOF'
feat(graph-viz): add minimap navigation

task: 202604121500-graph-viz-minimap
EOF
)"
```

### 4.3 修改最近一次提交（amend）

仅在该 commit **尚未推送**时使用。

```bash
git add <补丁文件>
git commit --amend                        # 同时编辑信息
git commit --amend --no-edit              # 仅追加文件，不改信息
```

**禁止**对已 push 的提交执行 amend，会污染他人本地历史。

### 4.4 拆分一个提交为多个

```bash
git reset HEAD~                           # 撤销最近 commit，保留改动到工作区
git add -p                                # 按 hunk 重新拆分暂存
git commit -m "..."                       # 第一份
git add -p
git commit -m "..."                       # 第二份
```

### 4.5 合并多个提交（squash）

```bash
git rebase -i HEAD~3                      # 合并最近 3 个 commit
# 编辑器中将后 2 个的 pick 改为 squash 或 fixup
```

如果使用 Claude Code 这类 CLI 代理，必须用 `git rebase --interactive` 之外的手段，因为代理不能进入交互式编辑器。可以改用：

```bash
GIT_SEQUENCE_EDITOR="sed -i '2,\$ s/^pick/squash/'" git rebase -i HEAD~3
```

---

## 5. 同步与推送工作流

### 5.1 拉取远端更新

```bash
git fetch origin                          # 仅拉取，不改本地分支
git fetch --prune origin                  # 同时清理已删除的远端分支引用
git pull --rebase origin <branch>         # 拉取并 rebase 本地提交到远端之上
```

**禁止使用 `git pull`（不带 `--rebase`）**。默认行为会产生无意义的 merge commit。

### 5.2 首次推送新分支

```bash
git push -u origin <branch>               # -u 同时设置 upstream
```

### 5.3 后续推送

```bash
git push                                  # 已设置 upstream 后可直接 push
```

### 5.4 rebase 后强制推送（自己的分支）

rebase 会改写 commit 的 SHA，因此必须强制 push。**禁止 `--force`，必须用 `--force-with-lease`**：

```bash
git push --force-with-lease
```

`--force-with-lease` 会先检查远端 HEAD 是否还是你 fetch 时的状态，避免覆盖他人的新提交。`--force` 则不做任何检查，会无脑覆盖。

### 5.5 同步主干到本地特性分支

定期把 main 的最新进度同步到自己的特性分支非常重要，越久不同步，最后合并时冲突越大。建议每天开工前或拉取上游通知后立刻同步一次。

#### 5.5.1 标准流程：rebase（推荐）

本仓库**默认使用 rebase 同步**，原因是合并到 main 时只允许 fast-forward，而 rebase 才能保证你的分支始终能 ff。

```bash
# 1. 进入要同步的特性分支 worktree
cd 00-代码手术刀/feat/<task-slug>

# 2. 工作区必须是干净的，先确认
git status -sb
#   - 有未提交改动：先 commit 或 stash
#   - 有未追踪文件：通常无所谓，rebase 不动它们

# 3. 拉取远端最新状态（不会修改本地分支）
git fetch origin

# 4. 看一下 main 比本分支多了哪些提交（可选，理解一下要拉的内容）
git log --oneline ..origin/main           # 仅看 main 比当前分支多的
git log --oneline origin/main..           # 仅看本分支比 main 多的

# 5. 执行 rebase
git rebase origin/main
#   场景 A：无冲突 → 自动完成，提示 "Successfully rebased"
#   场景 B：有冲突 → 中断在某次 commit 上，进入冲突解决流程（见第 7 节）

# 6. 推回远端（rebase 改写了 SHA，必须强制推送）
git push --force-with-lease
```

**stash 配合 rebase**：

```bash
git stash push -u -m "wip before sync main"
git fetch origin
git rebase origin/main
git stash pop
```

#### 5.5.2 中途要 abort 怎么办

如果 rebase 进行到一半发现冲突过多、解决思路不清晰，或意识到 rebase 起点选错了，可以**随时无损 abort**：

```bash
git rebase --abort
```

abort 之后分支恢复到 rebase 之前的状态，**没有任何改动丢失**。然后可以重新规划：换 merge 策略、先做小范围 fixup、或者拉同事一起评估。

#### 5.5.3 备选流程：merge（仅限特殊场景）

只有以下情况才用 merge 而不是 rebase：

- 该特性分支已经被多人共享（其他人在本分支 push 了 commit），你不能改写公共历史
- 分支已存在很久，rebase 后续冲突解决成本远高于一次性 merge
- 该分支永远不会合并回 main（纯实验、纯演示）

```bash
cd feat/<task-slug>
git fetch origin
git merge origin/main                     # 产生一条 merge commit
# 解决冲突后：
git commit                                # merge commit 的信息会自动生成
git push                                  # 不需要 --force
```

⚠️ 一旦在分支上引入 merge commit，**就再也不能用 ff-only 合并到 main**。届时必须改用 squash merge，或者把整段历史 rebase 重写。所以 merge 同步是不可逆决策，慎用。

#### 5.5.4 多次同步累积的处理

如果分支已经长时间没同步、main 上累积了很多改动：

```bash
git fetch origin
# 先看清要拉多少
git log --oneline ..origin/main | wc -l

# 如果只有几十条且改动范围与本分支不重叠：直接 rebase
git rebase origin/main

# 如果上百条且涉及大量重构：分批次 rebase 更可控
git rebase origin/main~50                 # 先 rebase 到 50 条以前
git rebase origin/main                    # 再继续到最新
```

分批 rebase 的好处是冲突一段一段解决，而不是一次性面对所有冲突。

---

### 5.6 同步主干到自己的多个并行 worktree

如果同时开了 `feat/drawing-agent`、`feat/graph-viz`、`feat/file-browser` 多个分支，main 一更新，所有这些都要同步。逐个进 worktree 执行 rebase 即可，没有捷径，但可以批量化：

```bash
cd 00-代码手术刀/code-scalpel
git fetch origin

for wt in feat/drawing-agent feat/file-browser feat/graph-viz feat/workbench; do
  echo "=== syncing $wt ==="
  cd ../$wt || continue
  if [ -n "$(git status --porcelain)" ]; then
    echo "  SKIP: $wt 有未提交改动"
    cd - > /dev/null
    continue
  fi
  git rebase origin/main && git push --force-with-lease
  cd - > /dev/null
done
```

冲突的分支会被脚本跳过（实际上是 rebase 会中断），需要手动进去解决。

---

## 6. 合并工作流

### 6.1 默认策略：rebase + fast-forward

本仓库**默认禁止 merge commit**，所有合并到 main 的操作必须 fast-forward（ff）。

#### 6.1.1 什么是 fast-forward

fast-forward 指的是：当 main 是被合并分支的**直接祖先**时，git 可以直接把 main 的指针向前移动到该分支的最新 commit，**不会产生新的合并 commit**，历史是一条直线。

```text
合并前：
main:                A → B → C
feat/x (基于 C):           ↘ D → E → F

ff 合并后：
main:                A → B → C → D → E → F
                                          ↑ (main 指针前进到 F)
```

只要特性分支已经 rebase 到最新 main，ff 就一定成功。这就是为什么本仓库强制先 rebase 再合并。

#### 6.1.2 标准合并流程：feat/drawing-agent → main

```bash
# === 第 1 步：在特性分支上完成 rebase ===
cd 00-代码手术刀/feat/drawing-agent

# 1.1 确保工作区干净
git status -sb
# 如有未提交改动，必须先 commit 或 stash

# 1.2 拉远端
git fetch origin

# 1.3 看一下 main 上有没有新增提交
git log --oneline ..origin/main
# 输出为空 → 不需要 rebase，直接进入第 2 步
# 输出非空 → 执行 rebase

# 1.4 rebase（如有冲突，进入第 7 节解决，再回来继续）
git rebase origin/main

# 1.5 确认本分支历史已建在 origin/main 之上
git log --oneline --graph -10

# 1.6 强制推送（rebase 改写了 SHA）
git push --force-with-lease

# === 第 2 步：在 main worktree 执行 ff 合并 ===
cd ../../code-scalpel
git checkout main
git pull --rebase origin main

# 2.1 确认 main 与 origin/main 一致
git status -sb                            # 应显示 "Your branch is up to date"

# 2.2 ff-only 合并（这一步无法产生冲突，因为 1.4 已经处理过）
git merge --ff-only feat/drawing-agent

# 2.3 推送 main
git push origin main
```

`--ff-only` 是关键：如果因为某种原因（例如 main 在第 1 步之后又被别人推了新提交）不能 ff，git 会报错退出，**不会**自动产生 merge commit。这是一道安全闸门，强制你回到第 1 步重新 rebase。

#### 6.1.3 ff-only 失败的恢复流程

```text
错误信息：
fatal: Not possible to fast-forward, aborting.
```

含义：你 rebase 之后到执行 ff-only 之前，main 又被别人推了新提交。处理：

```bash
# 1. 回到特性分支再 rebase 一次
cd ../feat/drawing-agent
git fetch origin
git rebase origin/main                    # 解决可能的新冲突
git push --force-with-lease

# 2. 回 main 重试 ff
cd ../../code-scalpel
git pull --rebase origin main
git merge --ff-only feat/drawing-agent
git push origin main
```

如果一直失败（main 一直在被推），说明协作太活跃，需要协调一个时间窗口。

#### 6.1.4 合并后的清理（推荐立即执行）

```bash
cd code-scalpel

# 1. 删除 worktree
git worktree remove ../feat/drawing-agent

# 2. 删除本地分支
git branch -d feat/drawing-agent          # -d 会校验已合并

# 3. 删除远端分支
git push origin --delete feat/drawing-agent

# 4. 清理本地远端引用
git fetch --prune origin
```

完整说明见第 8.4 节。

### 6.2 squash merge（特殊场景）

如果某个分支历史过于零散（很多 wip commit），希望以一条整洁的提交进入 main：

```bash
cd code-scalpel
git checkout main
git pull --rebase origin main
git merge --squash feat/<task-slug>       # 把所有改动压成 staged 状态
git commit -m "$(cat <<'EOF'
feat(<scope>): <一句话总结整个分支的工作>

task: <task-id>
EOF
)"
git push origin main
```

squash 后该特性分支上的所有 commit 在 main 上变成单条 commit，原分支的细节历史依然保留在原分支。

⚠️ squash 之后，**原特性分支不能再 rebase 后继续合并**，因为新的 commit 是全新对象，原分支与 main 已无共同祖先关系。合并完成后必须立刻删除该分支。

### 6.3 cherry-pick：跨分支搬运单个提交

```bash
git cherry-pick <commit-sha>              # 把某个 commit 复制到当前分支
git cherry-pick <sha1> <sha2>             # 多个
git cherry-pick A..B                      # 区间（不含 A，含 B）
git cherry-pick --abort                   # 冲突时放弃
git cherry-pick --continue                # 解决冲突后继续
```

常见用途：

- 把 main 上的某个紧急修复 cherry-pick 到长期 release 分支
- 把误提交到 feat/A 的 commit 搬到 feat/B
- 把别人 PR 中的某一条 commit 单独搬过来用

---

### 6.4 冲突解决总览

只要同一区域的代码在两条历史线上都被修改，git 就无法自动合并，会**中断当前操作**并把冲突标记写入文件。冲突可能发生在以下命令中：

- `git rebase`
- `git merge`
- `git cherry-pick`
- `git revert`
- `git stash pop`

无论哪种来源，**冲突解决的步骤都是一样的**：识别 → 阅读 → 修改 → 标记已解决 → 继续原命令。

⚠️ 冲突中断时**永远不会丢失任何代码**。即便不知道怎么办，立刻 `--abort` 就能完整退回起点。

### 6.5 第一步：识别哪些文件有冲突

```bash
git status -sb
```

输出示例：

```text
## HEAD (no branch)
UU src/components/Editor.tsx
UU src/utils/parser.ts
AA src/new-feature.ts
M  README.md
```

状态码含义：

| 标记 | 含义                                 |
| ---- | ------------------------------------ |
| `UU` | 双方都修改了同一文件（最常见）       |
| `AA` | 双方都新增了同名文件                 |
| `DU` | 本地删除，对方修改                   |
| `UD` | 本地修改，对方删除                   |
| `DD` | 双方都删除（通常自动处理，不需介入） |
| `M`  | 已自动合并的文件，无需介入           |

只有 `U`/`A`/`D` 开头的需要处理。

### 6.6 第二步：阅读冲突标记

打开冲突文件，会看到这样的标记块：

```text
function calculateScore(items) {
<<<<<<< HEAD
  return items.reduce((sum, item) => sum + item.weight * 2, 0);
=======
  return items.reduce((sum, item) => sum + item.weight * item.factor, 0);
>>>>>>> feat/drawing-agent
}
```

含义：

- `<<<<<<< HEAD` 到 `=======`：**当前正在被改写的一方**的内容。在 rebase 中是 `origin/main` 的版本（"被 rebase 到的目标"），在 merge 中是当前分支的版本。
- `=======` 到 `>>>>>>> <ref>`：**正在被应用的提交**的内容。在 rebase 中是你自己分支的提交，在 merge 中是被合入的分支。

⚠️ **rebase 的 HEAD 是反直觉的**：
- 在 `git rebase origin/main` 中，HEAD 表示"目标分支 (origin/main)"，而 `>>>>>>>` 那一边才是"你自己的提交"。
- 在 `git merge feat/x` 中，HEAD 表示"当前分支"，`>>>>>>>` 那一边是 `feat/x`。

记忆口诀：**HEAD 永远指向"已经存在的、你正在往里面塞东西的那一边"**。

#### 6.6.1 显示三方对比（更清晰）

只有两方对比有时不够，看不出原始版本是什么。开启三方标记：

```bash
git config --global merge.conflictStyle diff3
```

之后冲突标记会变成：

```text
<<<<<<< HEAD
  return items.reduce((sum, item) => sum + item.weight * 2, 0);
||||||| merged common ancestors
  return items.reduce((sum, item) => sum + item.weight, 0);
=======
  return items.reduce((sum, item) => sum + item.weight * item.factor, 0);
>>>>>>> feat/drawing-agent
```

中间多了一段 `||||||| merged common ancestors`，显示**两方分叉前的共同祖先**版本。这样能立刻看出"原本是 `weight`，A 把它改成了 `weight * 2`，B 把它改成了 `weight * factor`"，从而做出正确的合并决定。**强烈推荐开启**。

### 6.7 第三步：解决冲突

#### 6.7.1 方式一：手动编辑（最常用）

直接打开文件，删除所有 `<<<<<<<`、`=======`、`>>>>>>>` 标记行（如果开启了 diff3 还有 `|||||||`），保留你想要的最终代码。可能是：

- 完全保留某一方
- 两方都保留（按某种顺序）
- 两方都不要，写一份全新的代码
- 写一份既包含两方意图的合并版本

完成后保存文件。

#### 6.7.2 方式二：直接选择某一方

```bash
git checkout --ours <file>                # 完全采用 HEAD（rebase 中是目标分支）
git checkout --theirs <file>              # 完全采用引入端（rebase 中是你的提交）
```

⚠️ rebase 中的 ours/theirs 含义与 merge **相反**，使用前务必确认当前是哪种操作：

| 操作         | `--ours` 指的是      | `--theirs` 指的是      |
| ------------ | -------------------- | ---------------------- |
| `merge`      | 当前分支             | 被合入分支             |
| `rebase`     | 被 rebase 到的目标   | 你自己正在 rebase 的提交 |
| `cherry-pick` | 当前分支             | 被 pick 的提交         |

#### 6.7.3 方式三：使用 mergetool

```bash
git mergetool                             # 启动配置的 GUI 工具
git mergetool --tool=vimdiff
git mergetool --tool=meld
```

mergetool 会逐文件打开三方对比界面，适合复杂逻辑冲突。注意它会留下 `<file>.orig` 备份文件，处理完用 `git clean -fd '*.orig'` 清理（先 `-ndx` 预览）。

#### 6.7.4 方式四：用对比工具直接看历史版本

```bash
git show :1:<file>                        # 共同祖先版本
git show :2:<file>                        # HEAD 版本（ours）
git show :3:<file>                        # 引入端版本（theirs）
```

可以把这些 dump 到临时文件做精细对比：

```bash
git show :1:src/parser.ts > /tmp/base.ts
git show :2:src/parser.ts > /tmp/ours.ts
git show :3:src/parser.ts > /tmp/theirs.ts
diff -u /tmp/base.ts /tmp/ours.ts
diff -u /tmp/base.ts /tmp/theirs.ts
```

### 6.8 第四步：标记已解决并继续

```bash
# 1. 验证文件中没有遗留冲突标记
grep -nE '^(<<<<<<<|=======|>>>>>>>|\|\|\|\|\|\|\|)' <file>

# 2. 标记为已解决
git add <file>

# 3. 继续原操作
git rebase --continue
git merge --continue
git cherry-pick --continue
git revert --continue
```

如果改的文件本身没问题但你决定**整段保留 HEAD 不要引入新改动**：

```bash
git rebase --skip                         # 跳过当前这条引入端的 commit
```

⚠️ `--skip` 会**丢弃**当前正在处理的这条 commit 的所有改动，确认它真的不该进来才能用。

### 6.9 重新解决冲突（如果第一次解错了）

发现某个文件解错了，想恢复到冲突中断时的原始三方状态：

```bash
git checkout --merge <file>               # 恢复冲突标记，重新解
```

或者保留两种历史一同显示：

```bash
git checkout --conflict=diff3 <file>
```

只有在尚未 `git add` 该文件 + 尚未 `--continue` 的情况下才能用。如果已经 add 但还没 continue：

```bash
git restore --staged <file>
git checkout --merge <file>
```

如果已经 `--continue` 了一步又发现错了，最干净的办法是 `--abort` 整个操作，重新开始。

### 6.10 二进制文件冲突

二进制文件（图片、字体、PDF、lockfile 中的二进制段等）无法用文本合并。`git status` 会显示成 `UU`，但无法手工 merge。处理方式：

```bash
# 完全采用某一方
git checkout --ours -- assets/logo.png
# 或
git checkout --theirs -- assets/logo.png
git add assets/logo.png
git rebase --continue
```

如果两方的二进制改动都需要保留，必须**人工选择**最终该是哪一份，无法做"既要又要"的合并。可以用图形工具看看两方的二进制内容，或直接找上下文 commit 的作者沟通。

### 6.11 rerere：让 git 记住你解过的冲突

如果一个长期分支频繁 rebase 主干，每次都会遇到**几乎相同的冲突**反复出现。开启 rerere 后 git 会记住你的解决方案，下次遇到相同冲突自动应用：

```bash
git config --global rerere.enabled true
```

之后只要你解过一次某个冲突，后续相同模式的冲突 git 会自动重新应用你之前的解法。配合长寿命特性分支非常省力。

### 6.12 中止：把一切退回起点

无论冲突解到一半还是全部解完但发现思路不对，**任何时候**都可以无损中止：

```bash
git rebase --abort
git merge --abort
git cherry-pick --abort
git revert --abort
```

abort 之后分支恢复到操作开始前的精确状态，工作区干净，未提交的本地改动（如果是 stash 之前的）需要 `git stash pop` 取回。

### 6.13 完整案例演练

场景：你在 `feat/graph-viz` 上工作了 2 周，main 上同事改了 `src/utils/parser.ts` 的某个函数，恰好你也改了同一个函数。现在要 rebase 同步。

```bash
# === 1. 进入特性分支 worktree ===
cd 00-代码手术刀/feat/graph-viz
git status -sb
# ## feat/graph-viz
# 工作区干净

# === 2. 拉远端 ===
git fetch origin

# === 3. 看看要拉多少 ===
git log --oneline ..origin/main
# 4f8a9bc fix(parser): handle null edge case
# 2c1d3ef refactor(parser): extract validation helper

# === 4. 启动 rebase ===
git rebase origin/main
# Auto-merging src/utils/parser.ts
# CONFLICT (content): Merge conflict in src/utils/parser.ts
# error: could not apply 8e2f1ab... feat(graph-viz): add minimap parser
# Resolve all conflicts manually, mark them as resolved with
# "git add <files>", then run "git rebase --continue".

# === 5. 看冲突文件 ===
git status -sb
# UU src/utils/parser.ts

# === 6. 打开文件查看冲突标记 ===
# (使用编辑器打开 src/utils/parser.ts，看到 <<<<<<< 标记)

# === 7. 看看两方原始版本帮助决策 ===
git show :2:src/utils/parser.ts | head -50      # ours: origin/main 的版本
git show :3:src/utils/parser.ts | head -50      # theirs: 你的提交版本

# === 8. 手动编辑文件，整合两方逻辑 ===
# 删除所有 <<<<<<< / ======= / >>>>>>> 标记行
# 保留同事的 null check + 你的 minimap 解析逻辑

# === 9. 验证标记已清理 ===
grep -nE '^(<<<<<<<|=======|>>>>>>>)' src/utils/parser.ts
# 无输出 = 干净

# === 10. 标记已解决 ===
git add src/utils/parser.ts

# === 11. 验证语法/逻辑（关键！）===
npm run lint src/utils/parser.ts
npm run test src/utils/parser
# 通过后才能 continue

# === 12. 继续 rebase ===
git rebase --continue
# 可能还会遇到下一个 commit 的冲突，重复 5–11 步

# === 13. 全部完成后 ===
git log --oneline --graph -10           # 验证历史是直线
git push --force-with-lease

# === 14. 在主仓 ff 合并 ===
cd ../../code-scalpel
git checkout main
git pull --rebase origin main
git merge --ff-only feat/graph-viz
git push origin main
```

### 6.14 冲突解决的常见反模式

| 反模式                                  | 后果                                       | 正确做法                                       |
| --------------------------------------- | ------------------------------------------ | ---------------------------------------------- |
| 直接删掉所有 `<<<<<<<` 行就 `add`       | 标记被删但代码仍是错的混合体               | 仔细看每段，决定保留哪边或如何整合             |
| `--continue` 前不跑测试                 | 把冲突解错的代码作为一条 commit 入历史     | continue 前必须 lint + 测试                    |
| 大量冲突时无脑 `--theirs` 全部覆盖      | 同事的改动全没了，等于 force push 覆盖     | 一个文件一个文件看，确认不要哪一方再用         |
| rebase 中途 `git commit`                | 创建出意料之外的额外 commit，污染历史      | rebase 中只能用 `--continue` / `--skip` / `--abort` |
| 解到一半不想解了 → `git reset --hard`   | 可能丢失暂存或工作区里其他文件             | 用 `git rebase --abort` 干净退出               |
| 冲突解完直接 `git push`（未 force）     | 推送被拒                                   | rebase 后必须 `git push --force-with-lease`    |

---

## 7. 回退与撤销工作流

### 7.1 撤销工作区未暂存的修改

```bash
git restore <file>                        # 单文件
git restore .                             # 当前目录全部
git checkout HEAD -- <file>               # 等价旧写法
```

⚠️ 不可逆，未暂存的改动会丢失。

### 7.2 撤销暂存（但保留工作区改动）

```bash
git restore --staged <file>
git reset HEAD <file>                     # 等价旧写法
```

### 7.3 撤销最近一次提交（未推送）

```bash
git reset --soft HEAD~                    # 撤销 commit，保留 staged 改动
git reset --mixed HEAD~                   # 撤销 commit，改动回到工作区（默认）
git reset --hard HEAD~                    # 撤销 commit 并丢弃所有改动 ⚠️
```

`--hard` 是危险操作，丢失的改动只能靠 `git reflog` 找回。

### 7.4 撤销已推送的提交（必须用 revert）

```bash
git revert <commit-sha>                   # 生成一个反向 commit
git push
```

`revert` 不改写历史，是唯一安全的"撤销已推送代码"的方式。**禁止**对已推送的 commit 用 `reset` + `force push`，会打乱他人本地状态。

### 7.5 回退到指定历史版本（本地）

```bash
git reset --hard <commit-sha>             # 工作区彻底回到某个 commit
```

⚠️ 仅限本地未推送的情况。如果已推送，必须新建一条 revert commit。

### 7.6 找回误删的提交（reflog）

```bash
git reflog                                # 查看所有 HEAD 移动历史
git reflog --all                          # 含所有 ref
git checkout <reflog-sha>                 # 落地到某个历史状态
git branch <rescue-branch> <reflog-sha>   # 在那个状态新建分支保命
```

reflog 默认保留 90 天，是 git 的"后悔药"。任何 `reset --hard`、误删分支、误 rebase 都可以从这里恢复。

### 7.7 找回误删的分支

```bash
git reflog                                # 找到该分支最后的 HEAD sha
git branch <branch-name> <sha>            # 在该 sha 重建分支
```

---

## 8. 删除工作流

### 8.1 删除本地分支

```bash
git branch -d <branch>                    # 仅当已合并到上游时允许
git branch -D <branch>                    # 强制删除（未合并也删）⚠️
```

强烈建议先用 `-d`，被拒绝时再决定是否真的要 `-D`。

### 8.2 删除远端分支

```bash
git push origin --delete <branch>
```

⚠️ 删除远端分支前必须确认：

- 没有未合并的 PR
- 没有他人正在该分支上工作
- 不是受保护的主干分支

### 8.3 删除 worktree

正确流程：

```bash
cd code-scalpel
git worktree remove ../feat/<task-slug>           # 干净 worktree
git worktree remove --force ../feat/<task-slug>   # 含未提交改动时强制删除 ⚠️
```

**禁止**直接 `rm -rf` worktree 目录。这样会留下孤儿元数据，主仓 `.git/worktrees/` 下还残留指针文件。如果不慎做了，必须执行：

```bash
cd code-scalpel
git worktree prune                        # 清理失效记录
```

### 8.4 删除分支 + worktree 的完整流程

合并完成后清理某个 feature 分支的标准动作：

```bash
cd code-scalpel
# 1. 删 worktree
git worktree remove ../feat/<task-slug>
# 2. 删本地分支
git branch -d feat/<task-slug>
# 3. 删远端分支
git push origin --delete feat/<task-slug>
# 4. 清理本地的远端引用
git fetch --prune origin
```

### 8.5 清理 prunable worktree

如果 `git worktree list` 显示某个 worktree 标记为 `prunable`（指向不存在的目录），说明物理目录被人手动删除了：

```bash
git worktree prune -v                     # -v 显示清理详情
```

---

## 9. 紧急抢救场景

### 9.1 误执行 `git reset --hard` 丢失改动

```bash
git reflog                                # 找到 reset 之前的 HEAD sha
git reset --hard <previous-sha>           # 回到那个状态
```

### 9.2 误执行 `git rebase` 把分支搞坏

```bash
git reflog                                # 找到 rebase 前的 HEAD sha
git reset --hard <previous-sha>
```

### 9.3 误删 stash

```bash
git fsck --no-reflog | grep commit        # 查找 dangling commit
git show <sha>                            # 确认是要找的 stash
git stash apply <sha>
```

### 9.4 误 force push 覆盖了远端他人提交

如果对方还有本地副本：让对方 `git push --force-with-lease` 把他的状态推回去。

如果没有：从你本地的 reflog 里找回那段历史（前提是你之前 fetch 过）：

```bash
git reflog show origin/<branch>
git push origin <recovered-sha>:<branch> --force-with-lease
```

### 9.5 工作区文件被误删（未提交）

```bash
git restore <file>                        # 文件未暂存过：从 HEAD 恢复
```

### 9.6 找回未追踪文件被 `git clean -fd` 误删

**无解**。`git clean` 删除的是 git 不知道的文件，没有任何记录。**永远不要无脑 `git clean -fd`**，先 `git clean -ndx` 看清要删什么。

---

## 10. 远端管理

### 10.1 查看远端

```bash
git remote -v
```

### 10.2 修改远端 URL

```bash
git remote set-url origin <new-url>
```

### 10.3 添加额外远端（fork 协作场景）

```bash
git remote add upstream <upstream-url>
git fetch upstream
git rebase upstream/main
```

### 10.4 清理本地的失效远端引用

```bash
git fetch --prune origin
```

---

## 11. 命令速查表

| 场景                           | 命令                                                                   |
| ------------------------------ | ---------------------------------------------------------------------- |
| 新建 feature 分支 + worktree   | `git worktree add ../feat/<slug> -b feat/<slug>`                       |
| 拉取远端某分支建 worktree      | `git worktree add ../feat/<slug> feat/<slug>`                          |
| 列出 worktree                  | `git worktree list`                                                    |
| 删 worktree                    | `git worktree remove ../feat/<slug>`                                   |
| 清理 prunable worktree         | `git worktree prune`                                                   |
| 同步主干到本分支               | `git fetch origin && git rebase origin/main`                           |
| 强制推送（安全版）             | `git push --force-with-lease`                                          |
| 合并到 main（仅 ff）           | `git checkout main && git merge --ff-only feat/<slug>`                 |
| 删除本地分支                   | `git branch -d feat/<slug>`                                            |
| 删除远端分支                   | `git push origin --delete feat/<slug>`                                 |
| 撤销工作区改动                 | `git restore <file>`                                                   |
| 撤销 staged                    | `git restore --staged <file>`                                          |
| 撤销最近 commit（保留改动）    | `git reset --soft HEAD~`                                               |
| 撤销已推送 commit              | `git revert <sha> && git push`                                         |
| 找回误删提交/分支              | `git reflog` → `git branch <name> <sha>`                               |
| 暂存未完成改动                 | `git stash push -u -m "<msg>"`                                         |
| 取出 stash                     | `git stash pop`                                                        |
| 跨分支搬 commit                | `git cherry-pick <sha>`                                                |

---

## 12. 红线与禁止事项

以下操作在本仓库**严格禁止**，违反需立即回滚：

1. **禁止 `git push --force`**（必须使用 `--force-with-lease`）
2. **禁止对已推送的 commit 执行 `commit --amend`**
3. **禁止对已推送的 commit 执行 `reset` + `force push`**（必须 revert）
4. **禁止 `git pull` 不带 `--rebase`**（产生 merge commit）
5. **禁止 `git merge`（非 ff-only）合并到 main**（必须先 rebase 再 ff）
6. **禁止 `git add .` 或 `git add -A`**（容易带入敏感文件与构建产物）
7. **禁止直接 `rm -rf` worktree 目录**（必须 `git worktree remove`）
8. **禁止 `git clean -fd` 不预览**（先 `-ndx` 检查）
9. **禁止跳过 git hook（`--no-verify`）**
10. **禁止在 commit message 中省略 `task: <task-id>` 字段**

---

## 13. 与 CLAUDE.md 工作流的对接

本手册仅覆盖 **Git 操作层面**。每次代码改动都必须叠加 `CLAUDE.md` 中规定的「分析—设计—实施—验证—闭环」交付流程：

1. 在 `agentic/tasks/<task-id>/` 下产出 5 份交付文档（S 级任务可简化）
2. 在 `commands.md` 中如实记录所有 shell 命令
3. commit message 中的 `task: <task-id>` 必须与目录名一致
4. 未完成闭环不视为任务完成

完整交付要求请回看 `CLAUDE.md`。
