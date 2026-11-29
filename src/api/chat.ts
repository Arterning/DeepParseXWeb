import { TOKEN_KEY } from "@/lib/auth"

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://172.16.1.16:8001"

export interface ChatReference {
  ref_index: number
  doc_id: number
  doc_name: string
  content_preview: string
}

export interface ChatFile {
  id: number
  name: string
  type: string
}

export interface ChatMessage {
  id?: number
  sender: "user" | "bot" | "assistant"
  content: string
  chunks?: ChatReference[]
  file_ids?: ChatFile[]
  created_time?: string
  agent_steps?: Record<string, unknown>[]
}

export interface ChatSession {
  id: number
  topic: string
  messages?: ChatMessage[]
  created_time: string
  updated_time?: string
}

export interface ChatSearchResult {
  id: number
  topic: string
  hit: string
  created_time: string
}

export interface StreamEvent {
  type: "status" | "tool_call" | "thought" | "tool_result" | "answer"
  data: Record<string, unknown>
}

export async function chatOnce(params: {
  question: string
  session_id?: number
  file_ids?: number[]
  send_history: boolean
  agent_mode: false
  effort: string
  max_tool_rounds: number
}, signal?: AbortSignal) {
  return request<{ answer: string; references?: ChatReference[]; message_id?: number }>("/api/v1/sys/chat", {
    method: "POST",
    body: JSON.stringify(params),
    signal,
  })
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY)
  const headers = new Headers(init.headers)
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || (body.code && body.code !== 200)) {
    if (response.status === 401) localStorage.removeItem(TOKEN_KEY)
    throw new Error(body.msg || body.detail || `请求失败（${response.status}）`)
  }
  return (body.data ?? body) as T
}

export const getChatSessions = () =>
  request<ChatSession[]>("/api/v1/sys/chat_session/current-user-sessions")

export const getChatSession = (id: number) => request<ChatSession>(`/api/v1/sys/chat_session/${id}`)

export const cancelChat = (sessionId: number) => request<void>("/api/v1/sys/chat/cancel", {
  method: "POST",
  body: JSON.stringify({ session_id: sessionId }),
})

export const createChatSession = (topic: string) =>
  request<ChatSession>("/api/v1/sys/chat_session", {
    method: "POST",
    body: JSON.stringify({ topic }),
  })

export const updateChatSession = (id: number, patch: Partial<Pick<ChatSession, "topic" | "messages">>) =>
  request<void>(`/api/v1/sys/chat_session/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  })

export const deleteChatSessions = (ids: number[]) => {
  const query = new URLSearchParams()
  ids.forEach((id) => query.append("pk", String(id)))
  return request<void>(`/api/v1/sys/chat_session?${query}`, { method: "DELETE" })
}

export const searchChatSessions = (keyword: string) =>
  request<ChatSearchResult[]>(`/api/v1/sys/chat_session/search?${new URLSearchParams({ keyword })}`)

export async function uploadChatFile(file: File): Promise<ChatFile> {
  const form = new FormData()
  form.append("file", file)
  return request<ChatFile>("/api/v1/sys/upload/upload_for_chat", { method: "POST", body: form })
}

export async function* chatStream(
  params: {
    question: string
    session_id?: number
    file_ids?: number[]
    send_history: boolean
    agent_mode: boolean
    agent_type?: "general" | "text2sql"
    effort: string
    max_tool_rounds: number
  },
  signal: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const token = localStorage.getItem(TOKEN_KEY)
  const response = await fetch(`${API_BASE_URL}/api/v1/sys/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(params),
    signal,
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.msg || body.detail || `请求失败（${response.status}）`)
  }
  const reader = response.body?.getReader()
  if (!reader) throw new Error("服务器没有返回流式响应")
  const decoder = new TextDecoder()
  let buffer = ""
  let eventType: StreamEvent["type"] = "status"
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""
      for (const line of lines) {
        if (line.startsWith("event: ")) eventType = line.slice(7).trim() as StreamEvent["type"]
        else if (line.startsWith("data: ")) {
          try {
            yield { type: eventType, data: JSON.parse(line.slice(6)) as Record<string, unknown> }
          } catch {
            // Ignore malformed or heartbeat frames.
          }
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}
