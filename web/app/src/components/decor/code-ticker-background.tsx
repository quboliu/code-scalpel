/**
 * CodeTickerBackground —— hero 区全屏装饰背景：多行静态铺底的代码符号 / 关键字。
 *
 * - 完全静止，不做动画（曾迭代过滚动版，最终用户选定静态）。
 * - 奇偶行做小幅水平错位，避免整齐网格的呆板感。
 * - 仅装饰：pointer-events: none / user-select: none / aria-hidden。
 * - 中心渐隐由外层 .code-ticker-fade 遮罩负责（见 page.tsx）。
 */

// 14 行主题各异的代码符号串
const ROWS = [
    '+  =  ·  (  )  ~  @  #  %  &  |  ^  <  >  ::  =>  ?.  ??  ...  !==',
    'import · export · const · let · async · await · return · yield',
    'SELECT · FROM · WHERE · JOIN · GROUP BY · ORDER BY · LIMIT · INDEX',
    'docker · nginx · redis · kafka · postgres · neo4j · s3 · grpc',
    'int · string · bool · void · null · undefined · float64 · byte · rune',
    'git · commit · branch · merge · rebase · stash · cherry-pick · HEAD',
    'func · struct · interface · chan · go · defer · range · select',
    'GET · POST · PUT · PATCH · DELETE · 200 · 301 · 404 · 500 · CORS',
    'try · catch · throw · finally · panic · recover · error · Result',
    'class · extends · implements · public · private · static · super',
    'useState · useEffect · useMemo · useRef · useCallback · props',
    'AST · CFG · DFG · token · parser · lexer · visitor · symbol',
    'CREATE · MATCH · RETURN · MERGE · DETACH · RELATIONSHIP · CYPHER',
    'TODO · FIXME · NOTE · HACK · @deprecated · @override · @internal',
]

// 用 nbsp + 中点分隔，避免 white-space:nowrap 下空格塌缩
const SEP = '  ·  '

// 把单行重复到足够宽（铺满容器横向）
function buildLine(row: string): string {
    return Array(8).fill(row).join(SEP) + SEP
}

// 14 行 tile 3 次 ≈ 42 行，铺满 720-760px hero 高度
const DISPLAY_ROWS = [...ROWS, ...ROWS, ...ROWS]

export function CodeTickerBackground() {
    return (
        <div
            className="pointer-events-none absolute inset-0 select-none overflow-hidden"
            aria-hidden="true"
        >
            <div className="flex h-full flex-col justify-center">
                {DISPLAY_ROWS.map((row, i) => (
                    <div
                        key={i}
                        className="code-ticker-row font-mono"
                        // 奇偶行小幅错位，打破整齐网格感
                        style={{ textIndent: i % 2 === 0 ? '0' : '-3.5em' }}
                    >
                        {buildLine(row)}
                    </div>
                ))}
            </div>
        </div>
    )
}
