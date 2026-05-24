# 04 部署与验证

## 文档信息

- Task ID: 202605211219-skill-card-redesign
- 需求标题: 重新设计 `/skills` 技能卡片封面与卡片 UI
- 日期: 2026-05-21
- 负责人: Codex

## 1. 验证范围

本次验证覆盖:

- 8 个技能封面 SVG 的本地 XML 语法。
- 本任务代码改动的 diff 空白检查。
- 前端 TypeScript 与 lint 可执行情况。
- 需审核方后续补充的真实浏览器视觉和症状级验证项。

本次未覆盖:

- Docker 镜像构建。
- 部署验证。
- 真实浏览器访问 `/skills` 的最终视觉验收。

以上未覆盖项符合用户约束: 不执行 Docker 构建、部署；构建、部署和症状级验证由审核方完成。

## 2. 构建 / 编译检查

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| TypeScript 全量检查 | `cd web/app && npx tsc --noEmit` | 未通过 | 被仓库现有测试文件引用缺失模块阻断: `src/__tests__/lib/*` 引用 `@/app/(dashboard)/codesets/[id]/graph/_lib/*`，该目录不存在。错误与本任务修改的 `/skills` 页面和 SVG 无直接关系 |
| 缺失目录确认 | `rg --files 'web/app/src/app/(dashboard)/codesets/[id]/graph/_lib'` | 未通过 | 命令确认该路径不存在，和 `tsc` 报错一致 |

## 3. 静态检查

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| SVG XML 语法 | `xmllint --noout web/app/public/skill-covers/*.svg` | 通过 | 8 个 SVG 均为合法 XML |
| SVG 外部引用和深色底关键字扫描 | `rg -n "#0f172a|#111827|#020617|script|http://|https://|url\\(" web/app/public/skill-covers` | 通过但有预期命中 | 仅命中 SVG 根节点的 `xmlns="http://www.w3.org/2000/svg"`，未发现脚本、外链图片、`url(...)` 或旧深色底关键字 |
| diff 空白检查 | `git diff --check` | 通过 | 未发现行尾空白或补丁格式问题 |
| ESLint 单文件检查 | `cd web/app && npx eslint 'src/app/(dashboard)/skills/page.tsx'` | 未通过 | 项目当前没有 ESLint 配置文件，ESLint 无法运行 |
| npm lint 脚本 | `cd web/app && npm run lint` | 未通过 | `next lint` 进入交互式初始化配置提示，当前环境不可作为非交互验证通过 |

## 4. 单元测试 / 集成测试

- 本任务不新增业务逻辑、接口逻辑或状态机逻辑，未新增单元测试。
- 未执行全量测试；本地优先执行了 TypeScript、SVG XML 和 diff 检查。
- TypeScript 全量检查因既有缺失 graph 模块引用失败，需在独立任务中修复或调整测试引用后再恢复全量通过。

## 5. 核心场景冒烟验证

本地未启动前端开发服务器，也未执行浏览器症状级验证。原因:

- 用户明确要求构建、部署、症状级验证由审核方完成。
- 本任务交付范围为代码改动和 5 份落盘文档。

审核方需补充验证:

1. 启动前端应用并访问 `/skills`。
2. 检查 8 个封面是否按路径正常加载，且整体为浅色、简约、自然、明亮风格。
3. 检查浅色模式下卡片标题、徽章、描述、项目标记和底部 meta 层级是否清晰。
4. 切换深色模式，检查浅色 SVG、卡片边框、徽章和文字是否协调可读。
5. hover 卡片并点击进入技能详情，确认交互未回退。
6. 检查不同类别、system 技能、带项目名技能、长标题和长项目名是否不溢出。

## 6. 部署步骤记录

- 未部署。
- 未构建 Docker 镜像。
- 未执行 `git commit` 或 `git push`。

## 7. 实际验证结论

- SVG 资源语法验证通过。
- 本任务 diff 空白检查通过。
- 全量 TypeScript 和 lint 目前不能作为通过证据，阻断原因已记录。
- 由于未执行浏览器症状级验证，发布结论为: 代码已就绪，等待审核方完成构建、部署前检查和视觉验收后再发布。
