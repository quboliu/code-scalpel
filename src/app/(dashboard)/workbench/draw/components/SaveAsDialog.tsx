'use client'

import { useState } from 'react'
import { Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
    createDiagramSet,
    type CreateDiagramSetRequest,
    type DiagramSetRow,
} from '../hooks/useDiagramSets'

interface Props {
    open: boolean
    onOpenChange: (open: boolean) => void
    engineId: string
    source: string
    onSaved?: (row: DiagramSetRow) => void
}

export function SaveAsDialog({ open, onOpenChange, engineId, source, onSaved }: Props) {
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [tagsInput, setTagsInput] = useState('')
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    function reset() {
        setName('')
        setDescription('')
        setTagsInput('')
        setError(null)
        setSaving(false)
    }

    async function handleSave() {
        if (!name.trim()) {
            setError('名称必填')
            return
        }
        setSaving(true)
        setError(null)
        const payload: CreateDiagramSetRequest = {
            name: name.trim(),
            engine: engineId,
            source,
            description: description.trim() || undefined,
            tags: tagsInput
                .split(',')
                .map((t) => t.trim())
                .filter((t) => t.length > 0)
                .map((t) => ({ tag: t })),
        }
        try {
            const row = await createDiagramSet(payload)
            onSaved?.(row)
            reset()
            onOpenChange(false)
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                if (!o) reset()
                onOpenChange(o)
            }}
        >
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>另存为图集</DialogTitle>
                    <DialogDescription>
                        保存当前 {engineId} 图到「我的图集」，可在 /diagram-sets 管理。
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-3 py-2">
                    <div className="grid gap-1.5">
                        <Label htmlFor="save-as-name">名称 *</Label>
                        <Input
                            id="save-as-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="例如：架构图 v1"
                            maxLength={255}
                            autoFocus
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="save-as-desc">描述</Label>
                        <Textarea
                            id="save-as-desc"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="可选"
                            rows={3}
                            maxLength={2000}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="save-as-tags">标签（逗号分隔）</Label>
                        <Input
                            id="save-as-tags"
                            value={tagsInput}
                            onChange={(e) => setTagsInput(e.target.value)}
                            placeholder="例如：架构, 后端, 数据流"
                        />
                    </div>
                    {error && (
                        <p className="text-xs text-destructive" role="alert">
                            {error}
                        </p>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                        取消
                    </Button>
                    <Button onClick={handleSave} disabled={saving || !name.trim()}>
                        <Save className="mr-1.5 h-4 w-4" />
                        {saving ? '保存中…' : '保存'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
