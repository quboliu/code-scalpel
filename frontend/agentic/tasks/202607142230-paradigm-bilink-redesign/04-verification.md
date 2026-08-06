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

## S4b Composer 双选用器与「参照中」验证（2026-07-15）

状态：代码门已全绿；真实栈门禁受环境可达性阻塞，未使用跳过开关，未执行 Docker 操作。

| ID | 验证面 | 证据 | 结果 |
| --- | --- | --- | --- |
| S4B-COMP-01 | `@` 两组候选、资产 ✦N、chip 副文案 | Composer 候选/选择/tray/browser Vitest | ✅ |
| S4B-COMP-02 | owner asset 首批无链时继续扫描 | `composer-candidate-catalog.test.ts` 回归 | ✅ |
| S4B-WIRE-01 | paradigm / asset 两种严格序列化 | `composer-paradigm-references.test.ts` | ✅ |
| S4B-WIRE-02 | Create Plan / Update Plan / 直接 generation / drawchat 传输契约 | API/domain/studio 定向 Vitest | ✅（调用面边界见 05） |
| S4B-VIS-01 | resolved 详情、出身、版本、via_asset、truncated、详情链接 | `resolved-references-indicator.test.tsx` | ✅ |
| S4B-VIS-02 | 无引用不渲染；生成中有解析占位 | 同上组件 Vitest | ✅ |
| S4B-I18N-01 | zh/en key 对齐 | JSON key 对称检查 + typecheck/build | ✅ |
| S4B-GATE-01 | lint / typecheck / OpenAPI drift / Vitest / build | `npm run gate` | ✅ 到 Studio smoke；135 files / 699 tests，build 成功 |
| S4B-ST-01 | Studio smoke / 全量 ST 真实栈 | gate 自动 smoke + `npm run test:st` | ⛔ 栈不可达 |

### 门禁实录

- `npm run gen:api`：通过，`openapi/openapi.yaml` 与 `src/lib/api-types.gen.ts` 同步。
- `npm run gate`：lint（仅仓库既有 warning）、typecheck、OpenAPI drift、135 个 Vitest 文件 / 699 个用例、Next production build 全部通过；最后 fail-closed Studio smoke 因 backend `http://localhost:8080/api/v1` 与 frontend `http://192.168.67.3:8000` 不可达而退出 1。
- `npm run test:st`：发现 47 个用例；9 个在 `login()` 的 `fetch failed` 处失败，38 个未运行。失败原因与 smoke 一致，测试未进入产品症状步骤。
- 原 worktree 的 Git index 位于仓外只读 linked-worktree 元数据。为让 drift gate 不把「无法写 index」误判为生成文件未提交，以 `/tmp` 影子 Git 元数据运行原样 `scripts/gate.sh`；未设 `CS_GATE_SKIP_ST`，源码与所有门禁命令未替换。

## S4b 前端总验收（2026-07-15，Claude 终验，真实栈 :8000 + 真实 LLM）

- **合并部署**：五批 commit ff 合 main、推送、前端镜像重建上线。
- **真实栈 gate**：全绿（lint/typecheck/OpenAPI drift/699 单测/Next 生产构建/ST smoke 4/4）。
- **全量 test:st**（S4b 触及 studio 生成流，ST 纪律硬要求）：**46 passed + 1 flaky**（A-MM-1 已知 LLM 方差用例，重试过），exit 0，零回归。
- **注入链端到端**（API 契约层，承重证据）：@范式建计划 → generate → 响应 `resolved_references` 正确回投（paradigm_id 匹配、title「证据驱动写作法」、origin=system）——证明 @范式 → 服务端 owner 解析 → 合参注入元数据全链路工作。
- **@ 候选面板实拍**（s4-3-mention-right.png）：`PARADIGMS · YOURS`（证据驱动写作法 + 摘要 + PARADIGM 标）与 `ASSETS · FOLLOW BILINKS TO PARADIGMS`（完整样本 + ✦1 徽标 + ASSET 标）两组候选 + `Browse all…` 发现入口，console error 0。§14.3 定案规格一字不差落地。
- **阈值修正实证**：短文档（<200 rune）创建后 paradigm list=0（阈值正确抑制入队，非缺陷），长文档（>200 rune）17s 出范式——S2b 登记的空草稿红条/成本问题根治验证。

**验收发现（登记，非阻塞）**：① Update Plan 与直接 generation.create 目前仓内无产品调用方，S4b 做到 transport-ready，待后续表面接入（codex 停手诚实报告）；② by-asset count 为 N+1，候选整组完成后发布避免高亮索引误选（codex 已处理）。

**S4 完全闭环**：S4a 后端注入 + S4b 前端 Composer，契约层 + 全量 ST + 实拍三重验证通过。

## S5b 圈选手创与融合画布验证（2026-07-15）

| ID | 验证面 | 方法 | 结果 |
| --- | --- | --- | --- |
| S5B-API-01 | OpenAPI / generated types | `npm run gen:api` | ✅ |
| S5B-CANVAS-01 | 手创保存序列化 | `paradigm-canvases.test.tsx` | ✅ `origin=user` + `asset_links[].link_origin=manual` |
| S5B-FUSE-01 | 融合继承序列化 | 同上 | ✅ `origin=fusion` + `fusion-inherit` + `source_paradigm_ids` |
| S5B-FUSE-02 | 冲突标注 | 同上 | ✅ `⚠` / conflict / 冲突行以醒目标注渲染 |
| S5B-SOUL-01 | 灵魂条入口 | SoulStrip 定向 Vitest | ✅ 提取跳转画布，抽屉提供融合入口 |
| S5B-I18N-01 | zh/en | JSON 解析 + typecheck | ✅ |

待总门禁回填：`npm run gate`（本切片不触及 studio/composer 路径，ST smoke 应跳过）。

## S5b 前端总验收（2026-07-15，Claude 终验，真实栈 + 真实 LLM）

- **合并部署**：五批 commit ff 合前端 main、推送、镜像重建上线。真实栈 `npm run gate` 全绿。
- **全量 test:st**（S5b 动资产列表与创作动线）：全通过（含 1 flaky 重试），零回归。
- **圈选手创画布实拍**（t5-2-draft-drafted.png）：多选 2 文档 → 画布左「SOURCE ASSETS·2」+ 顶部「What do they have in common?」意图 + 右 AI 起草「证据驱动范式」五分节可编辑 + **底部 applicability 派生填充**（S5a 修复在真实画布可视生效）+「Save paradigm · link 2 assets」。console error 0。
- **融合画布实拍**（t5-5-fusion.png）：2 源范式 →「⇌ Fuse paradigms」→ AI 融合「证据驱动与判断句融合范式」五分节合并 + 适用边界 + 左侧两 Handmade 源范式 + LINK INHERITANCE 继承链区 +「Create fused paradigm」。console error 0。

**S5 完全闭环**：S5a 后端（缺陷根治 + 冒烟 7/7）+ S5b 前端（gate + 全量 ST + 双画布实拍）。用户现可圈选资产手造范式、融合范式。
