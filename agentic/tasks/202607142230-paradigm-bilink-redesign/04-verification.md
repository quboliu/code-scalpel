# S2b 前端验证矩阵

状态：✅ 已通过；⏳ 待主代理终验。

| ID | 验证面 | 验证方法 | 通过标准 | 状态 |
| --- | --- | --- | --- | --- |
| API-01 | OpenAPI 同步 | YAML 解析 + `npm run gen:api` | 规格可解析，生成类型成功 | ✅ |
| API-02 | paradigms API 域 | API 文件定向静态检查 | 11 个操作均有类型封装，list 支持 target_kind/origin，by-asset 含 extraction | ✅ |
| API-03 | OpenAPI drift | `npm run gate` 内置 drift 门 | 规格与 `src/lib/api-types.gen.ts` 无漂移 | ⏳ |
| SOUL-01 | 生成中 | SoulStrip Vitest | 骨架 chips 与「正在为该资产提炼范式…」可见 | ✅ |
| SOUL-02 | 失败/重试 | SoulStrip Vitest | 内联错误可见，点击重试重新请求 by-asset | ✅ |
| SOUL-03 | 就绪 chips | SoulStrip Vitest | 显示出身、名称、版本及 disabled 提取占位 | ✅ |
| SOUL-04 | 就地抽屉 | SoulStrip Vitest | chip 可展开分节正文，详情链接正确 | ✅ |
| SOUL-05 | DOM id | 组件代码检查 + 多实例 DOM 实测 | 同页多个灵魂条的抽屉/分节 id 全局唯一 | ⏳ |
| MOUNT-01 | codeset 挂载 | 真实页面手验 | meta 行下显示完整条，不破坏头部布局 | ⏳ |
| MOUNT-02 | 文档挂载 | 真实页面手验 | 文档编辑器头部显示紧凑簇，不改动 Studio 生成/保存 | ⏳ |
| MOUNT-03 | 图集挂载 | 真实页面手验 | 图集详情头部显示紧凑簇 | ⏳ |
| DETAIL-01 | 模块/路由 | 模块 Vitest + build | `/paradigms` 与 `/paradigms/[id]` 被注册，无顶层 nav contribution | ⏳ |
| DETAIL-02 | 正文/元信息 | 详情页手验 | 左侧分节 Markdown，右侧出身、版本、适用边界、user_edited 完整 | ⏳ |
| DETAIL-03 | 版本/反链 | 详情页手验 | 版本下拉可切换冻结正文，反链按资产类型分组并可跳转 | ⏳ |
| DETAIL-04 | 编辑确认 | 详情编辑 Vitest | system 出身先出确认；user/fusion 直接进入四字段表单 | ⏳ |
| DETAIL-05 | 冻结/导出 | 详情页手验 | 冻结请求成功并刷新版本；导出下载 `.md` 正文 | ⏳ |
| SHELF-01 | 卡片/筛选 | 货架页手验 | 显示名称、类型、出身、关联数、版本、更新时间；两个筛选生效 | ⏳ |
| SHELF-02 | 空态 | 货架页手验 | 文案符合定案，动作 disabled 且 tooltip 为「S5 开放」 | ⏳ |
| I18N-01 | 双语 | zh/en 键对照 + typecheck/build | 无缺失键，中文使用「范式 / 按什么章法建成 / 出身」语汇 | ⏳ |
| GATE-01 | 总门禁 | `npm run gate` | lint、typecheck、drift、test、build 全绿；如命中 Studio 变更则 ST smoke 通过 | ⏳ |

## 已完成定向测试

`npx vitest run src/__tests__/components/paradigm-soul-strip.test.tsx`：1 个测试文件、4 个用例全部通过。

## 终验要点

- 长滚动资产页上检查灵魂条定位、展开和证据内链。
- 同页挂载多实例时检查 DOM id 冲突。
- 检查亮色、蓝 accent 和系统/手创/融合三色徽标。
- 真实栈验收时检查 console error；不执行 Docker 操作。

## frontend-verify 症状级验收结果（2026-07-15，Claude 终验，真实栈 :8000 + 真实登录表单 + 真实 LLM）

| 面 | 证据 | 结果 |
| --- | --- | --- |
| 登录（BFF cookie 用户路径） | LOGIN_URL=/codesets | ✅ |
| /paradigms 货架 | v2-shelf.png，1 卡片+徽标 | ✅ |
| /paradigms/[id] 详情页 | v3-detail.png：五分节渲染、System/Document 徽标、证据链接；正文为真实管道从验收文档抽出的范式 | ✅ |
| codeset 详情无 codeset 范式 | v7-codeset.png，0 chips 正确收起 | ✅ |
| studio 灵魂条·失败态 | w3-draft-late.png：`✦ Paradigms ⚠ extraction failed; will retry [Retry]` | ✅ |
| studio 灵魂条·就绪态 | x2-strip-final.png：`[System｜空文档范式 v1] [+ Extract]` chips 在编辑器头部 | ✅ |
| 抽屉 in-situ 截图 | 空草稿抽取 LLM 方差三试未复现就绪态；以单测（4/4 含抽屉展开）+ 详情页同渲染器截图兜底 | ⚠ 留 S4 验收补 |
| console error 门禁 | 全部走查页 0 error；一次瞬态 ERR_CONNECTION_CLOSED 未复现，`_rsc` prefetch abort 为 Next 正常行为 | ✅ |

**验收发现（登记改进项，非阻塞）**：空草稿创建即入队抽取→大概率 fail-closed 失败+用户见红条，浪费 LLM 调用且首屏体验差；建议 S4/S5 改为「内容达阈值的首次保存」触发。harness 侧：puppeteer-core 需 `NODE_PATH=<frontend>/node_modules` 兜底（verify.cjs 的 scripts/node_modules 猜测路径已失效）。
