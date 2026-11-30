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
export const ensureBrowserRuntime = () => request<BrowserRuntime>("/api/v1/sys/browser-runtime/ensure", { method: "POST" })

export interface DocumentListResult {
  items: DocumentDetails[]
  total: number
  page: number
  size: number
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
