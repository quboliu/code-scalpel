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
    Icon,
}: NavIconProps & {
    Icon: LucideIcon
}) {
    return (
        <Icon
            aria-hidden="true"
            className={className}
            focusable="false"
            size="1em"
            strokeWidth={1.9}
        />
    )
}

export function CodeNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={Code2} />
}

export function ArticleNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={FileText} />
}

export function DiagramNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={Network} />
}

export function SkillsNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={Zap} />
}

export function TackNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={Zap} />
}

export function TasksNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={Activity} />
}

export function MarketNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={LayoutGrid} />
}

export function WorkbenchNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} Icon={PenTool} />
}
