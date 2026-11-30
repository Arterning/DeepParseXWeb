import { TOKEN_KEY } from "@/lib/auth"

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://172.16.1.16:8001"

export interface DirectoryItem {
  id: number
  name: string
  parent_id?: number | null
  remark?: string
  created_time?: string
  children?: DirectoryItem[]
}

export interface DocumentDetails {
  id: number
  name: string
  title?: string
  type?: string
  doc_dir_id?: number
  content?: string
  html?: string
  file?: string
  workbook?: string
  desc?: string
  size?: number
  created_time?: string
  updated_time?: string
}

export interface DocumentPageResult {
  items: { text?: string; translation?: string; page_number?: number }[]
  total: number
}

export interface UploadTaskStatus {
  doc_id: number
  status: string
  progress?: number
  stage?: string
  error_message?: string
}

export interface BrowserRuntime {
  runtime_id: string
  status: string
  viewer_url: string
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json")
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || (body.code && body.code !== 200)) {
    throw new Error(body.msg || body.detail || `请求失败（${response.status}）`)
  }
  return (body.data ?? body) as T
}

export const getDirectories = () => request<DirectoryItem[]>("/api/v1/sys/doc_dirs")
export const getDocument = (id: number, signal?: AbortSignal) => request<DocumentDetails>(`/api/v1/sys/docs/${id}`, { signal })
export const getDocumentPages = (id: number, page = 1, signal?: AbortSignal) =>
  request<DocumentPageResult>(`/api/v1/sys/docs/${id}/pages?page=${page}&size=1`, { signal })
export const parseDocument = (id: number, name: string, doc_dir_id?: number) => request<void>(`/api/v1/sys/upload/parse/${id}`, {
  method: "POST",
  body: JSON.stringify({ name, doc_dir_id }),
})
export const getUploadTaskStatuses = (docIds: number[], signal?: AbortSignal) => request<{ items: UploadTaskStatus[] }>("/api/v1/sys/upload_task/status", {
  method: "POST",
  body: JSON.stringify({ doc_ids: docIds }),
  signal,
})
export const ensureBrowserRuntime = () => request<BrowserRuntime>("/api/v1/sys/browser-runtime/ensure", { method: "POST" })

export interface DocumentListResult {
  items: DocumentDetails[]
  total: number
  page: number
  size: number
}

export interface DocumentSearchResult {
  items: { doc_id: number; doc_name: string; doc_title?: string; doc_type?: string; hit?: string }[]
  total: number
}

export function searchDocuments(tokens: string, page = 1, size = 8, signal?: AbortSignal) {
  const query = new URLSearchParams({ tokens, page: String(page), size: String(size) })
  return request<DocumentSearchResult>(`/api/v1/sys/docs/search?${query}`, { signal })
}

export function getDocuments(params: { doc_dir_id?: number; page: number; size: number; name?: string }, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(params.page), size: String(params.size) })
  if (params.doc_dir_id !== undefined) query.set("doc_dir_id", String(params.doc_dir_id))
  if (params.name) query.set("name", params.name)
  return request<DocumentListResult>(`/api/v1/sys/docs?${query}`, { signal })
}

export const createDirectory = (name: string, parent_id?: number) => request<{ id: number }>("/api/v1/sys/doc_dirs", {
  method: "POST",
  body: JSON.stringify({ name, parent_id }),
})
export const updateDirectory = (id: number, patch: { name: string; parent_id?: number | null; remark?: string }) => request<void>(`/api/v1/sys/doc_dirs/${id}`, {
  method: "PUT",
  body: JSON.stringify(patch),
})
export const deleteDirectory = (id: number) => request<void>(`/api/v1/sys/doc_dirs/${id}`, { method: "DELETE" })
export const createDocument = (document: { name: string; title: string; type: string; content: string; doc_dir_id: number }) => request<{ id: number }>("/api/v1/sys/docs", {
  method: "POST",
  body: JSON.stringify(document),
})
export const updateDocument = (id: number, patch: { title?: string; name?: string; content?: string }) => request<void>(`/api/v1/sys/docs/${id}`, {
  method: "PUT",
  body: JSON.stringify(patch),
})
export const deleteDocument = (id: number) => {
  const query = new URLSearchParams({ pk: String(id) })
  return request<void>(`/api/v1/sys/docs?${query}`, { method: "DELETE" })
}

export function uploadDocument(file: File, onProgress?: (progress: number) => void): Promise<number> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onerror = () => reject(new Error("文件上传失败，请检查网络连接"))
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`文件上传失败（${xhr.status}）`))
        return
      }
      try {
        const response = JSON.parse(xhr.responseText) as { data?: { id?: number }; id?: number }
        const id = Number(response.data?.id ?? response.id)
        if (!id) throw new Error("上传接口没有返回文件 ID")
        resolve(id)
      } catch (error) {
        reject(error instanceof Error ? error : new Error("上传响应解析失败"))
      }
    }

    const form = new FormData()
    form.append("file", file)
    form.append("last_modified", new Date(file.lastModified).toISOString())
    form.append("size", String(file.size))
    const token = localStorage.getItem(TOKEN_KEY)
    xhr.open("POST", `${API_BASE_URL}/api/v1/sys/upload`, true)
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`)
    xhr.send(form)
  })
}

export async function downloadDocument(id: number, name: string) {
  const token = localStorage.getItem(TOKEN_KEY)
  const response = await fetch(`${API_BASE_URL}/api/v1/sys/docs/download/${id}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) throw new Error(`下载失败（${response.status}）`)
  const url = URL.createObjectURL(await response.blob())
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
