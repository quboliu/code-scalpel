# Lane A · T8-A AuthCard 共享件实施报告

- **批次**：T8-A（剩余唯一共享件 AuthCard；SelectionActionBar 与 `--topbar-h` 此前已完成并验收，本轮只读参照）
- **lane**：`feat/202607192147-kimi-uiux-lane-a-t8a-auth-card`
- **唯一依据**：`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` §2.8 T8-A 行（AuthCard `title/subtitle/error/footer/children`）与 §3 共享件表 AuthCard 行
- **状态**：白名单内实现、测试、报告均已落盘；按门禁纪律未运行任何命令

## 1. 实现文件

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/components/auth/AuthCard.tsx` | 新建 | canonical 认证卡布局 primitive，`src/components/auth/` 目录随本件建立 |
| `src/__tests__/auth/auth-card.test.tsx` | 新建 | Vitest 组件测试，8 个用例 |
| 本报告 | 新建 | — |

## 2. Props 契约

```ts
interface AuthCardProps {
    title: ReactNode        // 必填，渲染为 card heading（CardTitle），无默认文案
    subtitle?: ReactNode    // 可选，CardDescription；存在时与 heading 精确关联
    error?: ReactNode       // 可选，非空时渲染 role="alert" 区域
    footer?: ReactNode      // 可选页脚槽位（注册/登录互跳导航）
    children: ReactNode     // 正文槽位（消费者的表单）
    className?: string      // 透传合并到 Card 根节点
}
```

- 所有可见文字均由 props/children 提供，组件内零硬编码文案（英/华皆无）。
- 纯展示件：无 `useState`、无路由、无 API、无 toast、无表单校验、无图片、无 Suspense、无「忘记密码」链接——以上全部留给 T8-C 页面层。
- 仅消费既有原语：`ui/card`（Card/CardHeader/CardTitle/CardDescription/CardContent/CardFooter）与 `cn`；未新建第二套 Card/Button，未新增依赖。

## 3. 行为要点

### 无障碍

- 标题用 card heading（`CardTitle`，h3），`id` 由 React `useId` 生成，同页多卡不冲突（测试用例 6 覆盖）。
- `aria-describedby` 只在确有 subtitle 时挂在 heading 上并精确指向副标题 id；省略 subtitle 时该属性完全不出现（用例 2、3 覆盖）。
- `error` 非空时渲染独立 `role="alert"` 区域（位于标题区与正文之间，不吞错）；空字符串/缺省时不渲染（用例 4、5 覆盖）。
- 错误区、正文、页脚各自成块，互不挤压（用例 4 断言 alert 存在时 children/footer 仍可达）。

### 窄屏与宽屏

- 卡片根：`w-full min-w-0 max-w-md`——宽度收敛用 max-w token（28rem，与现有登录/注册页 `max-w-md` 一致），不以固定像素/viewport 假设实现；窄屏随容器收缩不横向溢出。
- CardHeader/CardContent/CardFooter 及 alert 均带 `min-w-0`，长内容不撑破布局（用例 7 覆盖）。

### 暗色模式 / token

- 卡片外观（`bg-card`/`text-card-foreground`/`border-border/60`/`shadow-hf`/`rounded-xl`）全部来自既有 `ui/card` primitive，未复制其规则。
- 错误区使用 `border-destructive/40 bg-destructive/10 text-destructive` semantic token，随 globals.css 暗色变量自动切换；全件零裸色值类（用例 8 断言无 `gray-/red-/blue-/white/black` 等调色板类）。

## 4. 测试覆盖（`src/__tests__/auth/auth-card.test.tsx`，8 例）

1. title/subtitle/children/footer 均按语义出现（heading 角色 + 各槽位内容）；
2. subtitle 存在时 heading 的 `aria-describedby` 精确等于副标题 id；
3. 省略 subtitle 时 heading 无 `aria-describedby`；
4. error 渲染 `role=alert` 且 children/footer 不受影响；
5. error 缺省/空字符串时无 `role=alert`；
6. 两个 AuthCard 同页渲染标题 id 不冲突；
7. 窄屏布局契约：`w-full`/`max-w-md`/`min-w-0`，无固定像素宽类；
8. 复用 Card token 外观（`bg-card`/`text-card-foreground`/`text-destructive`），无裸色值类。

## 5. 实际写域

仅上述白名单三文件（组件、测试、本报告）。`src/components/auth/` 与 `src/__tests__/auth/` 均为本轮新建目录。

## 6. 未触碰清单

- **T8-C 消费者页面**：`src/app/login/page.tsx`、`src/app/register/page.tsx` 只读参照，未改一行；AuthCard 接入、`role=alert` 迁移、Suspense 骨架、`.form-input/.btn-primary` token 化、`messages/*.json` 均留给 T8-C。
- **既有 T8-A 已验收件**：`src/components/hf/SelectionActionBar.tsx` 及其测试、`src/app/globals.css` 的 `--topbar-h: 4rem` 未重做、未修改。
- `messages/*.json`、`globals.css`、配置、依赖、API、任务计划、`commands.md` 均未改动。
- 未开始 T8-B、T8-C 或任何页面改造。

## 7. 未运行的命令

按本批纪律，未执行任何终端/构建/测试命令，包括但不限于：`npm test` / `vitest`、`npm run lint`、`tsc`/`next build`、`git` 任何子命令、dev server、Docker、网络请求；未使用 subagent，未读取工作区外路径。测试用例按 `src/__tests__/hf/selection-action-bar.test.tsx` 的既有惯例（`@testing-library/react` + `vitest`）编写，实际通过与否留待门禁执行验证，本报告不声称其已运行。
