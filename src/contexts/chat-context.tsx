import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

import { getChatSessions, type ChatSession } from "@/api/chat"

interface ChatContextValue {
  sessions: ChatSession[]
  loadingSessions: boolean
  sessionsError: string
  setSessions: (sessions: ChatSession[]) => void
  upsertSession: (session: ChatSession) => void
  removeSessions: (ids: number[]) => void
  refreshSessions: () => Promise<void>
}

const ChatContext = createContext<ChatContextValue | null>(null)

export function ChatProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [sessionsError, setSessionsError] = useState("")

  const refreshSessions = useCallback(async () => {
    setLoadingSessions(true)
    try {
      setSessions(await getChatSessions())
      setSessionsError("")
    } catch (error) {
      setSessionsError(error instanceof Error ? error.message : "获取对话列表失败")
    } finally {
      setLoadingSessions(false)
    }
  }, [])

  const upsertSession = useCallback((session: ChatSession) => {
    setSessions((current) => {
      const index = current.findIndex((item) => item.id === session.id)
      if (index < 0) return [session, ...current]
      return current.map((item) => item.id === session.id ? { ...item, ...session } : item)
    })
  }, [])

  const removeSessions = useCallback((ids: number[]) => {
    setSessions((current) => current.filter((item) => !ids.includes(item.id)))
  }, [])

  useEffect(() => {
    void refreshSessions()
  }, [refreshSessions])

  const value = useMemo<ChatContextValue>(() => ({
    sessions,
    loadingSessions,
    sessionsError,
    setSessions,
    upsertSession,
    removeSessions,
    refreshSessions,
  }), [sessions, loadingSessions, sessionsError, upsertSession, removeSessions, refreshSessions])

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

export function useChatWorkspace() {
  const value = useContext(ChatContext)
  if (!value) throw new Error("useChatWorkspace must be used inside ChatProvider")
  return value
}
