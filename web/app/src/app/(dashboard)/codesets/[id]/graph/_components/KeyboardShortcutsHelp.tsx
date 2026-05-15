'use client'

import { Dialog, DialogContent } from '@/components/ui/dialog'
import { type KeyboardShortcut, formatShortcut } from '../_hooks/useKeyboardShortcuts'

interface KeyboardShortcutsHelpProps {
    open: boolean
    onClose: () => void
    shortcuts: KeyboardShortcut[]
    locale: string
}

const CATEGORY_LABELS_ZH: Record<string, string> = {
    General: '通用',
    Navigation: '导航',
    View: '视图',
    Tour: '导览',
}

export function KeyboardShortcutsHelp({ open, onClose, shortcuts, locale }: KeyboardShortcutsHelpProps) {
    const isZh = locale === 'zh'
    const byCat = shortcuts.reduce<Record<string, KeyboardShortcut[]>>((acc, sc) => {
        (acc[sc.category] ||= []).push(sc)
        return acc
    }, {})
    const categories = Object.keys(byCat)

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
            <DialogContent className="max-w-[520px] p-0">
                <header className="border-b border-border/40 p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                        {isZh ? '快捷键' : 'Shortcuts'}
                    </p>
                    <h2 className="mt-0.5 font-serif text-2xl text-foreground">
                        {isZh ? '键盘速查' : 'Keyboard Cheatsheet'}
                    </h2>
                </header>
                <div className="max-h-[60vh] space-y-4 overflow-y-auto p-4">
                    {categories.map((cat) => (
                        <section key={cat}>
                            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                                {(isZh && CATEGORY_LABELS_ZH[cat]) || cat}
                            </h3>
                            <ul className="space-y-1">
                                {byCat[cat].map((sc, i) => (
                                    <li key={`${cat}-${i}`} className="flex items-center justify-between gap-3 rounded-md border border-border/30 bg-background/30 px-3 py-2">
                                        <span className="flex-1 text-sm text-foreground/90">{sc.description}</span>
                                        <kbd className="kbd font-mono text-[11px]">{formatShortcut(sc)}</kbd>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    )
}
