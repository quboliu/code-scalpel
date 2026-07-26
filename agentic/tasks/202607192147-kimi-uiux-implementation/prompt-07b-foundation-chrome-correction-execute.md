# F-CHROME 机械纠偏执行（全新 Kimi K3 session）

不要规划、不要推演 Tailwind 插件或 class 顺序，立即编辑。Codex 已裁决 Drawer 根解为 inline CSS animation variables；只执行。

护栏：cwd `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-chrome`，branch `feat/202607192147-kimi-uiux-foundation-chrome`。只先执行 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD`；不符即停。禁止 Git 写操作、测试、lint、typecheck、build、Docker、服务、网络、子 agent。

只可读写原 F-CHROME 的 5 组件、5 测试与 `reports/foundation-chrome.md`；不得改其他文件。

执行：

1. `PaneRailChrome.toggleLabel` 必填；移除内部 `Expand/Collapse` 英文拼接。`SearchInput.clearLabel` 必填；移除英文默认。`SelectionActionBar.label/clearLabel/formatCount` 必填，其中 `formatCount: (count:number)=>ReactNode`，live 文案只渲染 `formatCount(count)`。同步测试全部调用并断言 formatter 收到真实 count。
2. Drawer 不再尝试用相反方向 slide utility 与基类竞争。建立 side→React CSSProperties 的常量，对 `DialogContent.style` 内联设置以下 custom properties（inline specificity 确定覆盖基类 utility）：
   - left：enter/exit x=`-100%`，y=`0`；
   - right：enter/exit x=`100%`，y=`0`；
   - bottom：enter/exit x=`0`，y=`100%`；
   - 三者 enter/exit scale=`1`。
   custom property 类型可用 `React.CSSProperties & Record<'--tw-enter-translate-x' | ... , string>` 或局部安全 cast，不用 `any`。保留 SIDE_CLASSES 只管静态位置尺寸，不新增 slide/zoom utility。
3. Drawer common class 加 `motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none motion-reduce:duration-0`。测试三 side 的 `style.getPropertyValue(...)` 精确断言上述变量，且 reduced-motion class 存在；不要再断言基类 class 被删除。description 有时 aria-describedby 指向真实元素，无时属性不存在。
4. CodeBlock `<pre role="region" aria-label ... tabIndex={0}>`；测试用 `getByRole('region',{name})`。有 language 时给 pre 加 `pt-8` 防角标覆盖首行，无 language 时不加，测试两态。
5. 更新报告：硬编码英语、动画变量、reduced-motion、CodeBlock role 的 Codex 纠偏及待复验。不要宣称测试已重新通过。

完成后仅 `git status --short` 与限定文件 diff；最终只列写入文件、越界/阻塞。
