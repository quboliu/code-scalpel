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
                width: 20,
                height: 20,
                borderRadius: Math.round(20 * 0.3),
                background: color,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                flexShrink: 0,
            }}
        >
            <Icon size={12} color="#fff" strokeWidth={1.7} />
        </span>
    )
}

export function CodeNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#3B82F6" Icon={Code2} />
}

export function ArticleNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#10B981" Icon={FileText} />
}

export function DiagramNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#8B5CF6" Icon={Network} />
}

export function SkillsNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#F43F5E" Icon={Zap} />
}

export function TackNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#F43F5E" Icon={Zap} />
}

export function TasksNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#14B8A6" Icon={Activity} />
}

export function MarketNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#EC4899" Icon={LayoutGrid} />
}

export function WorkbenchNavIcon({ className }: NavIconProps) {
    return <HomeStyleNavIcon className={className} color="#64748B" Icon={PenTool} />
}
