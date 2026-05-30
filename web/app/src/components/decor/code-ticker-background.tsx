/**
 * CodeTickerBackground —— hero 区全屏装饰背景：多行横向滚动的代码符号 / 关键字。
 *
 * - 奇偶行反向滚动形成视差，各行速度略不同（duration = 1200 + i * 60s，几乎静止的极缓漂移）。
 * - 纯 CSS transform 动画（keyframes 在 globals.css），零 JS 运行时开销。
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
const SEP = '  ·  '

// 把单行重复成「半幅」内容，含尾分隔；半幅宽 > 容器宽，杜绝露边
function buildHalf(row: string): string {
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
                {DISPLAY_ROWS.map((row, i) => {
                    const half = buildHalf(row)
                    const animationName = i % 2 === 0 ? 'codeTickerLeft' : 'codeTickerRight'
                    const animationDuration = `${1200 + i * 60}s`
                    return (
                        <div key={i} className="code-ticker-row font-mono">
                            <span style={{ animationName, animationDuration }}>
                                {half}
                                {half}
                            </span>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
