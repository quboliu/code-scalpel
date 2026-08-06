# 04 部署与验证

## 文档信息

- Task ID: 202606120857-polish-lexicon-scope-chip
- 需求标题: 术语册 scope 三层显式切换
- 日期: 2026-06-12
- 执行人: Codex
- 部署环境: 本地 worktree，未启动 dev server

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 依赖恢复 | `cd web/app && npm ci --prefer-offline --no-audit --no-fund` | 通过 | 初次 build 发现 `next: not found`，按 lockfile 恢复依赖 |
| 前端构建 | `cd web/app && npm run build` | 通过 | Next.js production build 退出码 0 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端单测 | 未执行 | 不适用 | 用户指定验证为 build，本次为页面交互改造且未新增测试 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 术语册接口集成 | 未执行 | 不适用 | 用户要求不跑 dev server；未做浏览器或真实后端冒烟 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| scope 查询参数 | 列表请求带 `scope=project|module|file`，模块/文件选中分组时带 `scope_ref` | 代码自查符合，build 通过 | 是 |
| 左侧树分组 | chip 切换后只展示当前层级分组 | 代码自查符合，build 通过 | 是 |
| 项目级收敛 | 默认 40 条，超过时出现「展开全部」；展开后 page size 200 | 代码自查符合，build 通过 | 是 |
| 原功能保留 | 状态条、双 tab、下载、搜索、domain、分页、证据链接仍存在 | 代码自查符合，build 通过 | 是 |

## 5. 部署步骤记录

1. 未执行部署。
2. 未启动 dev server。
3. 未运行 docker / compose。

## 6. 实际验证结果

### 6.1 成功项

- `cd web/app && npm run build` 最终通过。
- 最终 build 输出不再包含本次 lexicon 页面新增 warning。
- 构建输出包含 `/codesets/[id]/lexicon` 路由。

### 6.2 失败项

- 第一次 `npm run build` 失败，原因是 `web/app` 没有安装依赖，`next` 可执行文件不存在。

### 6.3 无法验证项

- 原因: 用户明确不跑 dev server，本轮不能打开真实页面做浏览器症状级验证。
- 风险: 无法在本轮确认真实数据下模块/文件分组数量是否超过后端 page size 200。
- 替代验证: production build + 代码路径自查。

## 7. 验证证据

- 构建命令: `cd web/app && npm run build`
- 结果: 退出码 0。
- 重要输出: `✓ Compiled successfully`、`✓ Generating static pages (34/34)`，路由清单包含 `/codesets/[id]/lexicon`。
- 备注: build 仍输出仓库既有 lint warnings，最终输出不含 `lexicon/page.tsx` warning。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是，用户指定的 build 已通过。
- 是否存在阻塞: 无。
