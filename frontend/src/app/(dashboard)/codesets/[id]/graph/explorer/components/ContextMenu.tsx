'use client'

export interface ContextMenuItem {
    key: string
    label: string
    danger?: boolean
    onClick: () => void
}

interface ContextMenuProps {
    x: number
    y: number
    items: ContextMenuItem[]
    onClose: () => void
}

// 画布右键菜单：fixed 定位，点击遮罩关闭。
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
    return (
        <>
            <div className="fixed inset-0 z-30" onClick={onClose} onContextMenu={(event) => { event.preventDefault(); onClose() }} />
            <div
                className="fixed z-40 min-w-[180px] rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
                style={{ left: Math.min(x, window.innerWidth - 200), top: Math.min(y, window.innerHeight - items.length * 32 - 16) }}
                data-testid="explorer-context-menu"
            >
                {items.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                            onClose()
                            item.onClick()
                        }}
                        className={`block w-full px-3 py-1.5 text-left text-xs transition-colors hover:bg-gray-100 ${item.danger ? 'text-red-600' : 'text-gray-700'}`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>
        </>
    )
}
