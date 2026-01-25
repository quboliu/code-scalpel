'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Plus, FolderOpen, Lock, Globe, ChevronRight } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { formatDate } from '@/lib/utils'

export default function ProjectsPage() {
    const { data, isLoading, error } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="text-center py-12">
                <p className="text-red-600">Failed to load projects</p>
            </div>
        )
    }

    const projects = data?.projects || []

    return (
        <div>
            {/* Page Header */}
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
                    <p className="mt-1 text-gray-600">
                        Manage your code analysis projects
                    </p>
                </div>
                <Link href="/projects/new">
                    <Button>
                        <Plus className="h-4 w-4 mr-2" />
                        New Project
                    </Button>
                </Link>
            </div>

            {/* Projects Grid */}
            {projects.length === 0 ? (
                <Card className="text-center py-12">
                    <CardContent>
                        <FolderOpen className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <h3 className="text-lg font-medium text-gray-900 mb-2">
                            No projects yet
                        </h3>
                        <p className="text-gray-600 mb-4">
                            Create your first project to start analyzing code
                        </p>
                        <Link href="/projects/new">
                            <Button>
                                <Plus className="h-4 w-4 mr-2" />
                                Create Project
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {projects.map((project: Project) => (
                        <Link key={project.id} href={`/projects/${project.id}`}>
                            <Card className="hover:border-primary-300 hover:shadow-md transition-all cursor-pointer">
                                <CardContent className="p-6">
                                    <div className="flex items-start justify-between">
                                        <div className="flex-1 min-w-0">
                                            <h3 className="text-lg font-semibold text-gray-900 truncate">
                                                {project.name}
                                            </h3>
                                            {project.description && (
                                                <p className="mt-1 text-sm text-gray-600 line-clamp-2">
                                                    {project.description}
                                                </p>
                                            )}
                                        </div>
                                        <ChevronRight className="h-5 w-5 text-gray-400 flex-shrink-0 ml-2" />
                                    </div>

                                    <div className="mt-4 flex items-center space-x-4 text-sm text-gray-500">
                                        <span className="flex items-center">
                                            {project.visibility === 'private' ? (
                                                <><Lock className="h-4 w-4 mr-1" /> Private</>
                                            ) : (
                                                <><Globe className="h-4 w-4 mr-1" /> Public</>
                                            )}
                                        </span>
                                        {project.language && (
                                            <span className="px-2 py-0.5 bg-gray-100 rounded text-xs font-medium uppercase">
                                                {project.language}
                                            </span>
                                        )}
                                    </div>

                                    <div className="mt-3 text-xs text-gray-400">
                                        Created {formatDate(project.created_at)}
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
