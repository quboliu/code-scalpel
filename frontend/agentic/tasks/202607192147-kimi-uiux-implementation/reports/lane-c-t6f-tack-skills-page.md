# T6-F / P33 #3—#7 `/tack/skills` 技能台账页精修 — 交付报告

- 任务：T6-F（P33 #3—#6 实现 + #7 测试）
- 工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 分支：`feat/202607192147-kimi-uiux-lane-c-t6f-tack-skills`（未做任何 Git 写操作）
- 基线：`07f227b4c8905415c0251a7f48ce24407c3e8575`（开工时 `git rev-parse HEAD` 核验一致，工作区干净）

## 一、P33 各项实现位置与行为

### #3 详情 disclosure 可访问性（`src/app/(dashboard)/tack/skills/page.tsx` SkillCard）

- 「详情」控制器为原生 `<button type="button">`，带准确 `aria-expanded`；`aria-controls` 指向 `skill-${slug}-details`，且**仅展开时输出**——折叠时不留孤立的 controls 引用（slug 在数据源内唯一，id 稳定）。
- 展开内容为 `<div id={detailsId} role="region" aria-label={t('tack.skills.detailsRegion', { name })}>`，可访问名由技能名衍生（如 "Details for Alpha Freeform"）。
- role prompt 的 `<pre>` 增加 `tabIndex={0}` 与 `aria-label={t('tack.skills.promptAriaLabel', { name })}`，保留 `whitespace-pre-wrap`、`max-h-[300px] overflow-auto` 滚动与纯文本插值（无 HTML 注入面）。
- 无双 `<footer>`（详情并入 AssetCard 的 footer ReactNode，未再渲染 footer 元素）、无嵌套 interactive control、无点击 div 伪造。

### #4 详情融入 AssetCard + `parseList` error 语义

- 删除了原 `AssetCard` 外层 `<div className="space-y-2">` + 卡片外并列白色详情面板；详情现作为 `footer` slot 内容渲染在同一张 `<article>` 内（测试用 `within(card).getByRole('region')` 锁定 DOM 归属）。`AssetCard` 未修改。
- `parseList(json)` 升级为 `{ items, error }`：`null/undefined/空白串` → `{ [], false }`（未设置 = 合法空列表，保持「所有工具可用」既有语义）；合法 JSON 数组 → `{ value, false }`（含合法空数组 `[]`，非 error）；非法 JSON 或合法但非数组 → `{ [], true }`。`allowed_tools` 与 `steps` 每张卡各解析一次。
- tools metadata 无效：footer 计数位显示 `—`（title 附完整说明，绝不显示 `all`），详情区渲染 `<p role="status">{t('tack.skills.allowedToolsInvalid')}</p>`，明确「请勿视为全部工具可用」；其余详情（steps/prompt）照常保留。
- strategy steps metadata 无效：详情区渲染 `<p role="status">{t('tack.skills.stepsInvalid')}</p>`，不渲染步骤列表；合法空步骤则不渲染步骤区（`steps.error || steps.items.length > 0` 才出 section），与解析失败严格区分。

### #5 搜索框收编

- 移除手写 `<Search>` 图标 + `<input>` 组合，改用 canonical `SearchInput`（仅消费，未修改组件）。
- `aria-label`/`placeholder`/`clearLabel` 分别走 `tack.skills.searchAriaLabel` / `searchPlaceholder` / `searchClear`；清除走组件默认 `onChange('')`，筛选立即恢复。
- 仍按 `name/slug/description/category/namespace` 大小写不敏感匹配；mode/category/namespace/source 组合逻辑不变。

### #6 内置／用户 facet

- 判定：`owner_id` 空/缺失 → 内置（`builtin`）；非空 → 用户（`user`）。与卡片 `builtinTag` 徽标同一判定。
- 侧栏新增「来源」facet（`sourceHeading`/`sourceBuiltin`/`sourceUser`），复用既有 `Pill`（`aria-pressed` 文字+ pressed 语义，非颜色单通道）；`builtin`/`user` Pill 仅在对应计数 > 0 时渲染，两者皆为 0 时整个 facet 不渲染——不产生零值误导 Pill。
- 与 mode（URL）、category、namespace、search 交集过滤（单选态 `sourceFilter: 'builtin' | 'user' | null`，同来源重复点击取消）；`clearFilters` 同步清空 source facet，`activeFilterCount` 计入它；source 计数基于当前 mode 数据集（`freeformSkills`），与 category/namespace 计数口径一致。
- facet 位于既有侧栏纵向 `flex-col` 布局，窄屏不横向溢出。

### #7 测试

`src/__tests__/tack/skills-page.test.tsx` 扩展至 **22 个测试全部通过**：

- query states（2）：retryable error 不假空态、loading 不假错误/空态。
- mode URL 单一真源（9）：missing/illegal/all、freeform、strategy、query preserving replace、bare path、无 render 后 replace（T4-D 回归全绿）。
- source facet（4）：owner_id 筛选/重复点击取消、与 category 交集 + clear 恢复、零值 Pill 不渲染、计数随 mode 数据集。
- disclosure a11y（1）：`aria-expanded`/`aria-controls`/region 可访问名/pre `tabIndex=0` + 本地化可访问名 + 折叠无孤立引用 + 详情在 `<article>` 内。
- malformed metadata（4）：malformed `allowed_tools` 诚实降级且不伪装 all、合法空 allow-list 保留 all-tools 语义、非数组 steps 降级且不渲染列表、合法步骤渲染/合法空步骤不渲染 section。
- SearchInput（1）：大小写不敏感过滤 + 清除按钮即时恢复（以可访问名 `searchbox`/`Clear search` 查找）。
- 既有筛选语义（1）：category Pill 过滤与取消。

## 二、写入文件清单（均在白名单内）

- `src/app/(dashboard)/tack/skills/page.tsx`（重写）
- `src/__tests__/tack/skills-page.test.tsx`（重写/扩展）
- `messages/en.json`、`zh.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`（仅 `tack.skills` 子树）
- 本报告 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6f-tack-skills-page.md`

## 三、`tack.skills` keys（六语 key set 严格一致，共 50 个，脚本核验全等且 value 非空）

新增 39 个：`searchAriaLabel`、`searchClear`、`modeHeading`、`modeAll`、`modeFreeform`、`modeStrategy`、`categoryHeading`、`categoryAnalysis`、`categoryExploration`、`categoryGeneration`、`categoryCustom`、`namespaceHeading`、`namespaceDoc`、`namespaceCommon`、`namespaceCode`、`namespaceDraw`、`namespaceSystem`、`sourceHeading`、`sourceBuiltin`、`sourceUser`、`countAll`、`countFiltered`、`emptyNoneTitle`、`emptyNoneDescription`、`emptyFilteredTitle`、`emptyFilteredDescription`、`typeFreeform`、`typeStrategy`、`builtinTag`、`allowedToolsLabel`、`allowedToolsHeading`、`allowedToolsNone`、`allowedToolsInvalid`、`stepsHeading`、`stepsInvalid`、`promptHeading`、`promptAriaLabel`、`detailsToggle`、`detailsRegion`。

保留并语义沿用 11 个：`title`、`subtitle`、`loadErrorTitle`、`loadErrorDescription`、`searchPlaceholder`、`clearFilters`（值改为带 `{count}` 插值）、`allTools`（值简化为计数位回退词）、`builtin`、`empty`、`steps`、`toolsCount`（后四者为子树内遗留 key，按「只扩充、不动其它子树」原则保留，并在六语中全部补齐翻译）。

ja/ko/ru/zh-TW 原有的英文占位文案（`searchPlaceholder`、`steps`、`subtitle`、`title` 等）本轮全部替换为对应语言译文，无 key 名残留、无未翻译占位。

## 四、验证命令与实际结果（均真实运行）

| 命令 | 结果 |
| --- | --- |
| `npm run test -- src/__tests__/tack/skills-page.test.tsx` | 1 file / **22 tests passed** |
| `npm run test -- src/__tests__/tack` | 8 files / **95 tests passed** |
| `npm run typecheck` (`tsc --noEmit`) | 通过，无输出 |
| `npx eslint 'src/app/(dashboard)/tack/skills/page.tsx' 'src/__tests__/tack/skills-page.test.tsx'` | exit 0，无告警 |
| `git diff --check` | 通过 |
| 六语 `tack.skills` key set 一致性脚本 | 6 份均 50 keys，完全一致，无空值 |
| 禁用模式扫描（`TODO/TBD/PLACEHOLDER/待补/同上/后续再说/window.location/setMode(/useState<.*mode/zh ?`） | 页面与测试均 0 命中 |

测试过程中的一次修复：首轮 5 个新测试因 Pill 可访问名中 label 与 count 之间无空格（accname 算法不为相邻 inline span 插入空格）而失败，已将断言由 `/^Built-in 1/` 改为 `/^Built-in/` + `textContent` 计数断言后全绿；非页面代码问题。

## 五、契约保持与边界确认

- **mode URL 单一真源不变**：`TackSkillsPage` 仍为 `<Suspense>` 壳 + `TackSkillsContent`；`deriveSkillMode()` 白名单派生原样保留；Pill 点击仍只 `router.replace(..., { scroll: false })`；无 `window.location`、无独立 mode state、无 URL 同步 effect。上述 9 条 T4-D 回归测试原样保留且全绿即为证据。
- 未启动/停止任何服务，未触碰 `:3000`，未跑 Playwright/Docker/网络请求/真实端口。
- 无任何 Git 写操作（无 commit/push/切分支/merge/rebase/reset），未触碰 `main`。
- 未使用 subagent；未读写工作区外路径。
- 未改 package/lockfile、OpenAPI、后端、Docker、部署文件、Studio、`/tack/workflows`、其它页面或共享组件（`SearchInput`/`AssetCard` 等仅消费）；未改 `commands.md`。
- 无暗色主题引入；亮色卡片与布局语言保持。

## 六、偏差与未决风险

- 白名单偏差：无。所有写入均在白名单内。
- 判断说明（非偏差）：`tack.skills` 子树内 4 个遗留 key（`builtin`/`empty`/`steps`/`toolsCount`）当前无代码引用，按「只扩充」原则保留并补齐六语翻译；若后续确认可删，属另一轮清理。
- 未决风险：无已知。未跑 e2e/浏览器（任务禁止），视觉层面以 DOM/class 断言与既有共享件样式为准。
