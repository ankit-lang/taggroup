/**
 * Browser-side unsigned upload to Cloudinary (NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET).
 * kind 'raw' keeps the file as-is (PDF downloads); 'image' also accepts a PDF, whose pages can then be
 * delivered as images (used for Meridian covers).
 */
export type UploadResult = { secure_url: string; bytes: number; pages?: number; format?: string }

export async function uploadToCloudinary(file: File, kind: 'image' | 'raw', folder?: string): Promise<UploadResult> {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET
  if (!cloudName || !uploadPreset) throw new Error('Cloudinary is not configured (NEXT_PUBLIC_CLOUDINARY_*).')
  const fd = new FormData()
  fd.append('file', file)
  fd.append('upload_preset', uploadPreset)
  if (folder) fd.append('folder', folder)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${kind}/upload`, { method: 'POST', body: fd })
  const data = await res.json().catch(() => ({}))
  if (!data.secure_url) throw new Error(data.error?.message || `Upload failed (HTTP ${res.status})`)
  return data as UploadResult
}
