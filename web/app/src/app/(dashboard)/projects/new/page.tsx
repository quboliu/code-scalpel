'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export default function NewProjectPage() {
    const router = useRouter()
    const queryClient = useQueryClient()
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [visibility, setVisibility] = useState<'private' | 'public'>('private')
    const [sourceType, setSourceType] = useState<'zip_upload' | 'git_url'>('zip_upload')
    const [language, setLanguage] = useState('go')
    const [error, setError] = useState('')

    const createMutation = useMutation({
        mutationFn: () =>
            api.projects.create({
                name,
                description,
                visibility,
                source_type: sourceType,
                language,
            }),
        onSuccess: (project) => {
            queryClient.invalidateQueries({ queryKey: ['projects'] })
            router.push(`/projects/${project.id}`)
        },
        onError: (err) => {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError('Failed to create project')
            }
        },
    })

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        createMutation.mutate()
    }

    return (
        <div className="max-w-2xl mx-auto">
            <div className="mb-6">
                <Link
                    href="/projects"
                    className="text-sm text-gray-600 hover:text-gray-900 flex items-center"
                >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Projects
                </Link>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Create New Project</CardTitle>
                    <CardDescription>
                        Set up a new code analysis project
                    </CardDescription>
                </CardHeader>
                <form onSubmit={handleSubmit}>
                    <CardContent className="space-y-6">
                        {error && (
                            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm">
                                {error}
                            </div>
                        )}

                        <Input
                            label="Project Name"
                            placeholder="My Awesome Project"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                        />

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Description
                            </label>
                            <textarea
                                className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                rows={3}
                                placeholder="Describe your project..."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Visibility
                            </label>
                            <div className="flex space-x-4">
                                <label className="flex items-center">
                                    <input
                                        type="radio"
                                        name="visibility"
                                        value="private"
                                        checked={visibility === 'private'}
                                        onChange={(e) => setVisibility(e.target.value as 'private')}
                                        className="h-4 w-4 text-primary-600 focus:ring-primary-500"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Private</span>
                                </label>
                                <label className="flex items-center">
                                    <input
                                        type="radio"
                                        name="visibility"
                                        value="public"
                                        checked={visibility === 'public'}
                                        onChange={(e) => setVisibility(e.target.value as 'public')}
                                        className="h-4 w-4 text-primary-600 focus:ring-primary-500"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Public</span>
                                </label>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Source Type
                            </label>
                            <select
                                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                value={sourceType}
                                onChange={(e) => setSourceType(e.target.value as 'zip_upload')}
                            >
                                <option value="zip_upload">Upload ZIP file</option>
                                <option value="git_url">Git URL (coming soon)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Language
                            </label>
                            <select
                                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                value={language}
                                onChange={(e) => setLanguage(e.target.value)}
                            >
                                <option value="go">Go</option>
                                <option value="java">Java</option>
                                <option value="rust">Rust</option>
                                <option value="python">Python (coming soon)</option>
                            </select>
                        </div>

                        <div className="flex justify-end space-x-3 pt-4">
                            <Link href="/projects">
                                <Button type="button" variant="outline">
                                    Cancel
                                </Button>
                            </Link>
                            <Button type="submit" isLoading={createMutation.isPending}>
                                Create Project
                            </Button>
                        </div>
                    </CardContent>
                </form>
            </Card>
        </div>
    )
}
