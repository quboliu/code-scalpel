'use client'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface ConfirmDialogProps {
    open: boolean
    title: string
    description?: string
    confirmLabel: string
    cancelLabel?: string
    /** 危险操作：确认键使用 destructive 样式。 */
    danger?: boolean
    /** 提交中：确认键 loading 且禁用，屏蔽 ESC/overlay/右上角关闭/取消键，避免误取消在途操作。 */
    pending?: boolean
    onConfirm: () => void
    onCancel: () => void
}

// 统一的确认对话框（含危险操作）。所有关闭路径（ESC/overlay/右上角 X/取消键）
// 都收敛到 onCancel；确认键每次点击只调一次 onConfirm。基于 ui/dialog.tsx（Radix），
// 不手写 overlay/focus trap/ESC。
export function ConfirmDialog({
    open,
    title,
    description,
    confirmLabel,
    cancelLabel = 'Cancel',
    danger = false,
    pending = false,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    // pending 期间吞掉一切关闭请求（含 ESC/overlay/X 触发的 onOpenChange），保护在途提交。
    const handleOpenChange = (nextOpen: boolean) => {
        if (nextOpen || pending) return
        onCancel()
    }
    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent
                showCloseButton={!pending}
                // 无 description 时显式传 undefined，抑制 Radix 的 aria-describedby 警告；
                // 有 description 时不传该 prop，保留 Radix 对 DialogDescription 的自动关联。
                {...(description ? {} : { 'aria-describedby': undefined })}
                onEscapeKeyDown={(event) => {
                    if (pending) event.preventDefault()
                }}
                onPointerDownOutside={(event) => {
                    if (pending) event.preventDefault()
                }}
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description ? <DialogDescription>{description}</DialogDescription> : null}
                </DialogHeader>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
                        {cancelLabel}
                    </Button>
                    <Button type="button" variant={danger ? 'destructive' : 'primary'} onClick={onConfirm} isLoading={pending}>
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
