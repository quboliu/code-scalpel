'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { Play } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'

export default function GraphDbQueryPage() {
    const { t } = useI18n()
    const params = useParams()
    const codesetId = params.codesetId as string
    const [cypherQuery, setCypherQuery] = useState('MATCH (n) RETURN n LIMIT 25')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [result, setResult] = useState<any>(null)

    const queryMutation = useMutation({
        mutationFn: () => api.graph.query(codesetId, cypherQuery),
        onSuccess: (data) => setResult(data),
    })

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle>{t('graphDb.queryConsole')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    <textarea
                        className="min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        value={cypherQuery}
                        onChange={(e) => setCypherQuery(e.target.value)}
                        placeholder="MATCH (n) RETURN n LIMIT 25"
                    />
                    <Button
                        onClick={() => queryMutation.mutate()}
                        isLoading={queryMutation.isPending}
                    >
                        <Play className="mr-1.5 h-4 w-4" />
                        {t('graphDb.runQuery')}
                    </Button>
                </CardContent>
            </Card>

            {result && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('graphDb.queryResult')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <pre className="max-h-[500px] overflow-auto rounded-md bg-muted p-4 font-mono text-xs">
                            {JSON.stringify(result, null, 2)}
                        </pre>
                    </CardContent>
                </Card>
            )}

            {queryMutation.error && (
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                    {queryMutation.error instanceof Error ? queryMutation.error.message : t('graphDb.queryError')}
                </div>
            )}
        </div>
    )
}
