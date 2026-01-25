'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    ArrowLeft, Play, Upload, GitBranch, Clock, CheckCircle,
    XCircle, Loader2, Eye, FolderOpen
} from 'lucide-react'
import { api, type Job } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

function getStatusIcon(status: string) {
    switch (status) {
        case 'success':
            return <CheckCircle className="h-4 w-4" />
        case 'failed':
        case 'timeout':
            return <XCircle className="h-4 w-4" />
        case 'processing':
            return <Loader2 className="h-4 w-4 animate-spin" />
        case 'pending':
        default:
            return <Clock className="h-4 w-4" />
    }
}

export default function ProjectDetailPage() {
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const [analyzeError, setAnalyzeError] = useState('')

    const { data: project, isLoading: projectLoading } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: jobsData, isLoading: jobsLoading } = useQuery({
        queryKey: ['jobs', projectId],
        queryFn: () => api.jobs.list(projectId),
        refetchInterval: 5000, // Poll every 5 seconds for job updates
    })

    const analyzeMutation = useMutation({
        mutationFn: () => api.jobs.create(projectId, project?.language || 'go'),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['jobs', projectId] })
            setAnalyzeError('')
        },
        onError: (err: Error) => {
            setAnalyzeError(err.message)
        },
    })

    if (projectLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
            </div>
        )
    }

    if (!project) {
        return (
            <div className="text-center py-12">
                <p className="text-red-600">Project not found</p>
            </div>
        )
    }

    const jobs = jobsData?.jobs || []
    const hasSuccessfulJob = jobs.some((j: Job) => j.status === 'success')

    return (
        <div>
            {/* Back Link */}
            <div className="mb-6">
                <Link
                    href="/projects"
                    className="text-sm text-gray-600 hover:text-gray-900 flex items-center"
                >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Projects
                </Link>
            </div>

            {/* Project Header */}
            <div className="mb-8">
                <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>
                {project.description && (
                    <p className="mt-2 text-gray-600">{project.description}</p>
                )}
                <div className="mt-4 flex items-center space-x-4">
                    <span className="px-3 py-1 bg-primary-100 text-primary-700 rounded-full text-sm font-medium uppercase">
                        {project.language || 'go'}
                    </span>
                    <span className="text-sm text-gray-500">
                        {project.visibility === 'private' ? 'Private' : 'Public'}
                    </span>
                </div>
            </div>

            {/* Action Cards */}
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4 mb-8">
                {/* Upload */}
                <Card>
                    <CardContent className="p-6">
                        <div className="flex items-center space-x-3 mb-4">
                            <div className="p-2 bg-blue-100 rounded-lg">
                                <Upload className="h-5 w-5 text-blue-600" />
                            </div>
                            <h3 className="font-semibold">Upload Code</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-4">
                            Upload a ZIP file containing your source code
                        </p>
                        <Link href={`/projects/${projectId}/upload`}>
                            <Button variant="outline" className="w-full">
                                Upload
                            </Button>
                        </Link>
                    </CardContent>
                </Card>

                {/* Analyze */}
                <Card>
                    <CardContent className="p-6">
                        <div className="flex items-center space-x-3 mb-4">
                            <div className="p-2 bg-green-100 rounded-lg">
                                <Play className="h-5 w-5 text-green-600" />
                            </div>
                            <h3 className="font-semibold">Run Analysis</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-4">
                            Start semantic analysis on uploaded code
                        </p>
                        {analyzeError && (
                            <p className="text-xs text-red-600 mb-2">{analyzeError}</p>
                        )}
                        <Button
                            variant="outline"
                            className="w-full"
                            onClick={() => analyzeMutation.mutate()}
                            isLoading={analyzeMutation.isPending}
                        >
                            Analyze
                        </Button>
                    </CardContent>
                </Card>

                {/* View Graph */}
                <Card>
                    <CardContent className="p-6">
                        <div className="flex items-center space-x-3 mb-4">
                            <div className="p-2 bg-purple-100 rounded-lg">
                                <GitBranch className="h-5 w-5 text-purple-600" />
                            </div>
                            <h3 className="font-semibold">View Graph</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-4">
                            Explore the knowledge graph visualization
                        </p>
                        <Link href={`/projects/${projectId}/graph`}>
                            <Button
                                variant={hasSuccessfulJob ? 'primary' : 'outline'}
                                className="w-full"
                                disabled={!hasSuccessfulJob}
                            >
                                <Eye className="h-4 w-4 mr-2" />
                                View Graph
                            </Button>
                        </Link>
                    </CardContent>
                </Card>

                {/* File Browser */}
                <Card>
                    <CardContent className="p-6">
                        <div className="flex items-center space-x-3 mb-4">
                            <div className="p-2 bg-amber-100 rounded-lg">
                                <FolderOpen className="h-5 w-5 text-amber-600" />
                            </div>
                            <h3 className="font-semibold">File Browser</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-4">
                            Browse your uploaded repository like GitHub
                        </p>
                        <Link href={`/projects/${projectId}/files`}>
                            <Button variant="outline" className="w-full">
                                Browse Files
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            </div>

            {/* Jobs List */}
            <Card>
                <CardHeader>
                    <CardTitle>Analysis Jobs</CardTitle>
                </CardHeader>
                <CardContent>
                    {jobsLoading ? (
                        <div className="flex justify-center py-4">
                            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                        </div>
                    ) : jobs.length === 0 ? (
                        <p className="text-center text-gray-500 py-4">
                            No analysis jobs yet. Upload code and run analysis to get started.
                        </p>
                    ) : (
                        <div className="divide-y">
                            {jobs.map((job: Job) => (
                                <div key={job.id} className="py-4 flex items-center justify-between">
                                    <div className="flex items-center space-x-4">
                                        <div className={`px-2.5 py-1 rounded-full text-xs font-medium flex items-center space-x-1 ${getStatusColor(job.status)}`}>
                                            {getStatusIcon(job.status)}
                                            <span className="capitalize">{job.status}</span>
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-gray-900">
                                                {job.language.toUpperCase()} Analysis
                                            </p>
                                            <p className="text-xs text-gray-500">
                                                Created {formatDate(job.created_at)}
                                            </p>
                                        </div>
                                    </div>
                                    {job.status === 'processing' && (
                                        <div className="text-sm text-gray-500">
                                            Progress: {job.progress}%
                                        </div>
                                    )}
                                    {job.error_message && (
                                        <div className="text-sm text-red-600 max-w-xs truncate">
                                            {job.error_message}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
