'use client'

import { useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { ArrowLeft, Upload, FileArchive, CheckCircle, AlertCircle } from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type UploadStep = 'select' | 'uploading' | 'confirming' | 'success' | 'error'

export default function UploadPage() {
    const params = useParams()
    const router = useRouter()
    const queryClient = useQueryClient()
    const projectId = params.id as string
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [file, setFile] = useState<File | null>(null)
    const [step, setStep] = useState<UploadStep>('select')
    const [progress, setProgress] = useState(0)
    const [errorMessage, setErrorMessage] = useState('')

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const uploadMutation = useMutation({
        mutationFn: async (selectedFile: File) => {
            setStep('uploading')
            setProgress(10)

            // Step 1: Get presigned URL
            const { upload_url, object_key } = await api.upload.getUrl(projectId)
            setProgress(30)

            // Step 2: Upload to S3
            await api.upload.uploadToS3(upload_url, selectedFile)
            setProgress(70)

            // Step 3: Confirm upload
            setStep('confirming')
            await api.upload.confirm(projectId, object_key)
            setProgress(100)

            return object_key
        },
        onSuccess: () => {
            setStep('success')
            queryClient.invalidateQueries({ queryKey: ['project', projectId] })
        },
        onError: (err) => {
            setStep('error')
            if (err instanceof ApiError) {
                setErrorMessage(err.message)
            } else {
                setErrorMessage('Upload failed. Please try again.')
            }
        },
    })

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0]
        if (selectedFile) {
            // Validate file type
            if (!selectedFile.name.endsWith('.zip')) {
                setErrorMessage('Please select a ZIP file')
                return
            }
            // Validate file size (max 100MB)
            if (selectedFile.size > 100 * 1024 * 1024) {
                setErrorMessage('File size must be less than 100MB')
                return
            }
            setFile(selectedFile)
            setErrorMessage('')
        }
    }

    const handleUpload = () => {
        if (file) {
            uploadMutation.mutate(file)
        }
    }

    const handleReset = () => {
        setFile(null)
        setStep('select')
        setProgress(0)
        setErrorMessage('')
        if (fileInputRef.current) {
            fileInputRef.current.value = ''
        }
    }

    return (
        <div className="max-w-2xl mx-auto">
            {/* Back Link */}
            <div className="mb-6">
                <Link
                    href={`/projects/${projectId}`}
                    className="text-sm text-gray-600 hover:text-gray-900 flex items-center"
                >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Project
                </Link>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Upload Source Code</CardTitle>
                    <CardDescription>
                        Upload a ZIP file containing your {project?.language?.toUpperCase() || 'code'} project
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {step === 'select' && (
                        <div className="space-y-6">
                            {/* Drop Zone */}
                            <div
                                className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-primary-500 transition-colors"
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".zip"
                                    onChange={handleFileSelect}
                                    className="hidden"
                                />
                                {file ? (
                                    <div className="flex items-center justify-center space-x-3">
                                        <FileArchive className="h-8 w-8 text-primary-600" />
                                        <div className="text-left">
                                            <p className="font-medium text-gray-900">{file.name}</p>
                                            <p className="text-sm text-gray-500">
                                                {(file.size / 1024 / 1024).toFixed(2)} MB
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <Upload className="h-10 w-10 text-gray-400 mx-auto mb-4" />
                                        <p className="text-gray-600 mb-2">
                                            Click to select a ZIP file
                                        </p>
                                        <p className="text-sm text-gray-400">
                                            Maximum file size: 100MB
                                        </p>
                                    </>
                                )}
                            </div>

                            {errorMessage && (
                                <div className="flex items-center space-x-2 text-red-600 text-sm">
                                    <AlertCircle className="h-4 w-4" />
                                    <span>{errorMessage}</span>
                                </div>
                            )}

                            <div className="flex justify-end space-x-3">
                                <Link href={`/projects/${projectId}`}>
                                    <Button variant="outline">Cancel</Button>
                                </Link>
                                <Button onClick={handleUpload} disabled={!file}>
                                    <Upload className="h-4 w-4 mr-2" />
                                    Upload
                                </Button>
                            </div>
                        </div>
                    )}

                    {(step === 'uploading' || step === 'confirming') && (
                        <div className="space-y-6 text-center py-8">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
                            <div>
                                <p className="text-lg font-medium text-gray-900">
                                    {step === 'uploading' ? 'Uploading...' : 'Confirming...'}
                                </p>
                                <p className="text-sm text-gray-500 mt-1">
                                    Please don&apos;t close this page
                                </p>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-2">
                                <div
                                    className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="space-y-6 text-center py-8">
                            <CheckCircle className="h-16 w-16 text-green-500 mx-auto" />
                            <div>
                                <p className="text-lg font-medium text-gray-900">
                                    Upload Successful!
                                </p>
                                <p className="text-sm text-gray-500 mt-1">
                                    Your code has been uploaded and is ready for analysis
                                </p>
                            </div>
                            <div className="flex justify-center space-x-3">
                                <Button variant="outline" onClick={handleReset}>
                                    Upload Another
                                </Button>
                                <Button onClick={() => router.push(`/projects/${projectId}`)}>
                                    Go to Project
                                </Button>
                            </div>
                        </div>
                    )}

                    {step === 'error' && (
                        <div className="space-y-6 text-center py-8">
                            <AlertCircle className="h-16 w-16 text-red-500 mx-auto" />
                            <div>
                                <p className="text-lg font-medium text-gray-900">
                                    Upload Failed
                                </p>
                                <p className="text-sm text-red-600 mt-1">
                                    {errorMessage}
                                </p>
                            </div>
                            <Button variant="outline" onClick={handleReset}>
                                Try Again
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
