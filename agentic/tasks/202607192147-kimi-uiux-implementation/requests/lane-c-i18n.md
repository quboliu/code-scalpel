# Lane C / T1-D i18n key 登记请求

Lane C（tack/hooks、memory、skills、tools 四页）生产代码已直接引用以下 8 个新 key（裁决：lane 阶段允许显示 raw key，集成 owner 在部署前补齐六语言 messages）。

| Key | English 建议 | 华文建议 |
| --- | --- | --- |
| `tack.hooks.loadErrorTitle` | Failed to load hooks | Hook 加载失败 |
| `tack.hooks.loadErrorDescription` | The hook list could not be retrieved. Check your connection and try again. | 无法获取 Hook 列表，请检查连接后重试。 |
| `tack.memory.loadErrorTitle` | Failed to load memories | 记忆加载失败 |
| `tack.memory.loadErrorDescription` | The memory list could not be retrieved. Check your connection and try again. | 无法获取记忆列表，请检查连接后重试。 |
| `tack.skills.loadErrorTitle` | Failed to load skills | 技能加载失败 |
| `tack.skills.loadErrorDescription` | The skill list could not be retrieved. Check your connection and try again. | 无法获取技能列表，请检查连接后重试。 |
| `tack.tools.loadErrorTitle` | Failed to load tools | 工具加载失败 |
| `tack.tools.loadErrorDescription` | The tool list could not be retrieved. Check your connection and try again. | 无法获取工具列表，请检查连接后重试。 |

补充说明：

- 四页同时引用 `common.retry` 作为 `ErrorState` 的 `retryLabel`；该 key 不在本次 8 个新 key 之列，若 messages 中已存在则无需新增，请集成 owner 核对。
- 需补齐语言：en、zh、zh-TW、ja、ko、ru（共六语言）。
- 使用位置：`src/app/(dashboard)/tack/{hooks,memory,skills,tools}/page.tsx` 的列表加载错误分支（共享组件 `src/components/hf/ErrorState.tsx`）。
