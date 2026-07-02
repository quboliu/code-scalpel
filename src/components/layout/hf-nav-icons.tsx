import {
    Activity,
    Code2,
    FileText,
    LayoutGrid,
    Network,
    PenTool,
    Zap,
    type LucideIcon,
} from 'lucide-react'

export type NavIconProps = {
    className?: string
}

export type NavIconComponent = (props: NavIconProps) => JSX.Element

function HomeStyleNavIcon({
    className,
    color,
    Icon,
}: NavIconProps & {
    color: string
    Icon: LucideIcon
}) {
    return (
        <span
            aria-hidden="true"
            className={className}
            style={{
                width: '1em',
                height: '1em',
                borderRadius: '0.3em',
                background: color,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                flexShrink: 0,
                verticalAlign: '-0.12em',
            }}
        >
            <Icon aria-hidden="true" focusable="false" size="0.62em" color="#fff" strokeWidth={1.8} />
        </span>
    )
}

export function CodeNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#7AA8F9" Icon={Code2} />
}

export function ArticleNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#62CFAE" Icon={FileText} />
}

export function DiagramNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#AE8EF8" Icon={Network} />
}

export function SkillsNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#F77B91" Icon={Zap} />
}

export function TackNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#F77B91" Icon={Zap} />
}

export function TasksNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#61CEC2" Icon={Activity} />
}

export function MarketNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#F17EB8" Icon={LayoutGrid} />
}

export function WorkbenchNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#9BA6B3" Icon={PenTool} />
}
