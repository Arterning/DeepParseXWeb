import { useEffect, useMemo, useState } from "react"
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  Command,
  Home,
  FolderTree,
  MessageSquareText,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react"

import { deleteChatSessions, searchChatSessions, updateChatSession, type ChatSearchResult } from "@/api/chat"
import { useChatWorkspace } from "@/contexts/chat-context"
import { FileSearchBox } from "@/components/file-search"

const PINNED_KEY = "lda-chat-pinned-sessions"

function loadPinned() {
  try { return JSON.parse(localStorage.getItem(PINNED_KEY) ?? "[]") as number[] } catch { return [] }
}

function SessionList() {
  const { sessions, loadingSessions, sessionsError, upsertSession, removeSessions } = useChatWorkspace()
  const sessionId = window.location.pathname.match(/^\/chat\/(\d+)/)?.[1]
  const navigate = useNavigate()
  const [pinned, setPinned] = useState(loadPinned)
  const [keyword, setKeyword] = useState("")
  const [results, setResults] = useState<ChatSearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const query = keyword.trim()
    if (!query) { setResults(null); setSearching(false); return }
    setSearching(true)
    const timer = window.setTimeout(() => {
      void searchChatSessions(query).then(setResults).catch(() => setResults([])).finally(() => setSearching(false))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [keyword])

  const sortedSessions = useMemo(() => [...sessions].sort((a, b) => {
    const aPin = pinned.indexOf(a.id)
    const bPin = pinned.indexOf(b.id)
    if (aPin >= 0 && bPin >= 0) return aPin - bPin
    if (aPin >= 0) return -1
    if (bPin >= 0) return 1
    return new Date(b.updated_time ?? b.created_time).getTime() - new Date(a.updated_time ?? a.created_time).getTime()
  }), [sessions, pinned])

  const togglePin = (id: number) => {
    const next = pinned.includes(id) ? pinned.filter((item) => item !== id) : [id, ...pinned]
    setPinned(next)
    localStorage.setItem(PINNED_KEY, JSON.stringify(next))
  }

  const renameSession = async (id: number, current: string) => {
    const topic = window.prompt("重命名对话", current)?.trim()
    if (!topic || topic === current) return
    const existing = sessions.find((item) => item.id === id)
    if (existing) upsertSession({ ...existing, topic })
    try { await updateChatSession(id, { topic }) }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : "重命名失败")
    }
  }

  const removeSession = async (id: number) => {
    if (!window.confirm("确定删除这条对话吗？删除后无法恢复。")) return
    try {
      await deleteChatSessions([id])
      removeSessions([id])
      const nextPinned = pinned.filter((item) => item !== id)
      setPinned(nextPinned)
      localStorage.setItem(PINNED_KEY, JSON.stringify(nextPinned))
      if (sessionId === String(id)) navigate("/chat", { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除对话失败")
    }
  }

  const displayed = results === null ? sortedSessions : results

  return (
    <section className="mt-7 flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-2 text-[11px] font-semibold tracking-[.13em] text-slate-400">
        <span>{results === null ? "最近对话" : "搜索结果"}</span>
        {keyword && <button onClick={() => setKeyword("")} aria-label="清除搜索" className="rounded p-1 hover:bg-slate-100"><X className="size-3.5" /></button>}
      </div>
      <label className="relative mt-2 block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
        <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索对话" className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-xs outline-none placeholder:text-slate-400 focus:border-sky-400" />
      </label>
      {error && <p role="alert" className="mt-2 px-1 text-xs text-red-600">{error}</p>}
      <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
        {loadingSessions || searching ? <p className="px-2 py-3 text-xs text-slate-400">正在加载…</p> : null}
        {!loadingSessions && !searching && !displayed.length && <p className="px-2 py-3 text-xs leading-5 text-slate-400">{sessionsError || (keyword ? "没有匹配的对话" : "还没有对话，开始一段新对话吧。")}</p>}
        {results === null && sortedSessions.map((session) => <div key={session.id} className={`group flex items-center rounded-lg pr-1 transition ${sessionId === String(session.id) ? "bg-sky-50 text-sky-900" : "text-slate-600 hover:bg-slate-50"}`}>
          <button onClick={() => navigate(`/chat/${session.id}`)} className="flex h-9 min-w-0 flex-1 items-center gap-2 px-2.5 text-left text-xs">
            {pinned.includes(session.id) && <Pin className="size-3 shrink-0 fill-current text-sky-600" />}
            <span className="truncate">{session.topic || "新对话"}</span>
          </button>
          <div className="hidden items-center group-hover:flex">
            <button title={pinned.includes(session.id) ? "取消置顶" : "置顶"} onClick={() => togglePin(session.id)} className="rounded p-1 hover:bg-white"><Pin className="size-3" /></button>
            <button title="重命名" onClick={() => void renameSession(session.id, session.topic)} className="rounded p-1 hover:bg-white"><Pencil className="size-3" /></button>
            <button title="删除" onClick={() => void removeSession(session.id)} className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600"><Trash2 className="size-3" /></button>
          </div>
        </div>)}
        {results?.map((result) => <button key={result.id} onClick={() => navigate(`/chat/${result.id}`)} className="block w-full rounded-lg px-2.5 py-2 text-left hover:bg-slate-50">
          <span className="block truncate text-xs text-slate-700">{result.topic || "新对话"}</span>
          {result.hit && <span className="mt-1 block truncate text-[11px] text-slate-400">{result.hit.replace(/<[^>]*>/g, "")}</span>}
        </button>)}
      </div>
    </section>
  )
}

export function WorkspaceLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const showSessions = location.pathname.startsWith("/chat")
  const showFiles = location.pathname.startsWith("/files")
  const showSettings = location.pathname.startsWith("/settings")

  return (
    <div className="flex h-svh min-h-0 overflow-hidden bg-background text-foreground">
      <aside className="flex h-full min-h-0 w-[248px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-4 py-5 text-sidebar-foreground">
        <div className="flex items-center gap-3 px-2"><div className="flex size-9 items-center justify-center rounded-xl bg-[#163b62] text-white"><Command className="size-[18px]" /></div><div className="font-semibold tracking-tight">LDA <span className="font-normal text-slate-500">Workspace</span></div></div>
        <nav className="mt-10 space-y-1" aria-label="主导航">
          <NavLink to="/" end className={({ isActive }) => `flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition ${isActive ? "bg-sky-50 font-medium text-sky-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}><Home className="size-[17px]" />首页</NavLink>
          <NavLink to="/chat" className={({ isActive }) => `flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition ${isActive ? "bg-sky-50 font-medium text-sky-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}><MessageSquareText className="size-[17px]" />对话</NavLink>
          <NavLink to="/files" className={({ isActive }) => `flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition ${isActive ? "bg-sky-50 font-medium text-sky-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}><FolderTree className="size-[17px]" />文件</NavLink>
        </nav>
        {showSessions && <>
          <button onClick={() => navigate("/chat")} className="mt-5 flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 transition hover:bg-slate-50"><Plus className="size-3.5" />新建对话</button>
          <SessionList />
        </>}
        <NavLink to="/settings" className={({ isActive }) => `mt-auto flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition ${isActive ? "bg-sky-50 font-medium text-sky-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}><Settings className="size-[17px]" />设置</NavLink>
      </aside>
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
        <header className="flex h-[68px] items-center gap-6 border-b border-border bg-background px-6 sm:px-8"><div className="shrink-0 text-sm text-muted-foreground">工作空间 <span className="mx-2 text-slate-300">/</span><span className="font-medium text-foreground">{showSessions ? "对话" : showFiles ? "文件" : showSettings ? "设置" : "首页"}</span></div><FileSearchBox /><div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800">{(localStorage.getItem("lda-remembered-username") || "L").slice(0, 1).toUpperCase()}</div></header>
        <Outlet />
      </main>
    </div>
  )
}
