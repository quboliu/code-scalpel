# commands.md — 202607160307-diagram-paradigm-consolidation（frontend）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent（前端引用面七项清单） | 组件树/API 客户端/Market borrow 链/composer kind/测试/i18n 穷举 + 误删红线名单 | 成功，入 02 |
| 2 | git rm：diagram-paradigm 目录(12 文件)、两个 domains、手写类型、孤儿 ParadigmWorkspace 家族(5 文件) | 主删除面 | 成功；paradigmMarkdown.ts 经 grep 确认被写作范式引用而保留 |
| 3 | python 锚定切除：barrel/composer 域/九文件 composer kind 链/Market borrow 整链/diagram-sets 列表页 Tabs 收敛/Toolbar/detail 绑定面板 | 联动改动 | 成功 |
| 4 | `npx tsc --noEmit` 迭代 ×3 | 编译面收口 | 修三个组件残留 case 分支 + 四个测试（quicklook fixture 换 diagram kind、candidate-catalog 删旧用例——一处锚切多闭括号即时修复、modules 期望更新、presentation 断言删除） |
| 5 | python 处理 openapi/openapi.yaml（删 9 path + 10 schema + 3 枚举/描述）+ `npm run gen:api` | 契约同步 | gen 净删 599 行；**插曲：sed 删枚举行时错删 writing_paradigm 一行，grep 复查抓获后就地恢复** |
| 6 | python json round-trip 清 i18n 六语言（reference.* 块 + 2 组 kind/type 键） | 文案清理 | 成功，顺带清出 zh actions 重复键 |
| 7 | `npm run check` | lint+typecheck+test | 708/708 绿 |
| 8 | `npm run gate`（后台管道） | 全量门禁 | **教训：`gate \| tee \| tail` 管道吞退出码，gate 实际在 OpenAPI drift 步骤因未提交 gen 变更拒跑而失败，ST smoke 未跑到；exit 0 是 tail 的**。纠正：drift 门按设计需干净树，改为 commit 后由 pre-push 完整执行 |
| 9 | `npm run test:st:smoke`（手动，打新前后端真实栈） | 症状级门禁补证 | **4/4 绿（37.4s）**——真实 LLM 生成走新统一范式注入路径全通 |
| 10 | frontend-verify `verify-consolidation.cjs` | 浏览器级走查 | diagram-sets 旧 Tab 消失/✦ 开关在；market 26 卡无 borrow；统一空间无恙；console error 0 |
| 11 | `git commit && git push`（pre-push 完整 gate） | 交付入库 | 见 04 |
