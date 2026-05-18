'use client'

import { FileText, Image as ImageIcon, Type } from 'lucide-react'

export type AttachmentTab = 'text' | 'file' | 'image'

type Props = {
    active: AttachmentTab
    onChange: (tab: AttachmentTab) => void
}

/**
 * AttachmentTabs is the three-way input mode selector (文本 / 文件 / 图片)
 * sitting just above the MentionInput textarea.
 *
 * P4-α only wires the `text` tab — selecting `file` / `image` shows a
 * placeholder. P4-β will plug in real file pickers + base64 encoding into
 * the SubmitPayload.attachments slot useDrawAgentChat already accepts.
 */
export function AttachmentTabs({ active, onChange }: Props) {
    return (
        <div className="flex items-center gap-1 border-b border-border bg-background px-2 pt-1 text-xs">
            <TabButton active={active === 'text'} onClick={() => onChange('text')} icon={<Type size={12} />} label="文本" />
            <TabButton active={active === 'file'} onClick={() => onChange('file')} icon={<FileText size={12} />} label="文件" disabledHint="P4-β" />
            <TabButton active={active === 'image'} onClick={() => onChange('image')} icon={<ImageIcon size={12} />} label="图片" disabledHint="P4-β" />
        </div>
    )
}

function TabButton({
    active,
    onClick,
    icon,
    label,
    disabledHint,
}: {
    active: boolean
    onClick: () => void
    icon: React.ReactNode
    label: string
    disabledHint?: string
}) {
    const isPlaceholder = !!disabledHint
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex items-center gap-1 rounded-t-md border-b-2 px-2 py-1 ${
                active
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            title={isPlaceholder ? `${label}（${disabledHint} 实装）` : label}
        >
            {icon}
            <span>{label}</span>
            {isPlaceholder ? (
                <span className="rounded bg-muted px-1 text-[9px] uppercase tracking-wide text-muted-foreground">
                    {disabledHint}
                </span>
            ) : null}
        </button>
    )
}
