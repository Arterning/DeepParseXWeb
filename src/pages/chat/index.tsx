import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react"
import { useNavigate, useParams } from "react-router-dom"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import {
  Bot,
  ChevronDown,
  FileText,
  LoaderCircle,
  PanelRightOpen,
  Paperclip,
  Send,
  Square,
  UserRound,
} from "lucide-react"

import {
  chatOnce,
  chatStream,
  cancelChat,
  createChatSession,
  getChatSession,
  updateChatSession,
  uploadChatFile,
  type ChatFile,
  type ChatMessage,
  type ChatReference,
  type ChatSession,
} from "@/api/chat"
import { Button } from "@/components/ui/button"
import { ChatWorkPanel } from "@/components/chat-work-panel"
import { useChatWorkspace } from "@/contexts/chat-context"
import { cn } from "@/lib/utils"

type ChatMode = "general" | "rag" | "text2sql"
type DisplayMessage = ChatMessage & { streaming?: boolean; error?: boolean; steps?: string[] }

const HISTORY_KEY = "lda-chat-send-history"
const MODE_KEY = "lda-chat-mode"

function formatDate(value?: string) {
  if (!value) return ""
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value))
}

export function ChatPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const { upsertSession } = useChatWorkspace()
  const [session, setSession] = useState<ChatSession | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [draft, setDraft] = useState("")
  const [files, setFiles] = useState<ChatFile[]>([])
  const [uploading, setUploading] = useState(false)
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [mode, setMode] = useState<ChatMode>(() => {
    const stored = localStorage.getItem(MODE_KEY)
    return stored === "rag" || stored === "text2sql" ? stored : "general"
  })
  const [sendHistory, setSendHistory] = useState(() => localStorage.getItem(HISTORY_KEY) !== "false")
  const [effort, setEffort] = useState("off")
  const [streamLabel, setStreamLabel] = useState("")
  const [workPanelOpen, setWorkPanelOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const newSessionRouteRef = useRef<number | null>(null)
  const sessionFiles = useMemo(() => {
    const byId = new Map<number, ChatFile>()
    messages.forEach((message) => {
      message.file_ids?.forEach((file) => byId.set(file.id, file))
      message.chunks?.forEach((reference) => {
        if (reference.doc_id && !byId.has(reference.doc_id)) {
          byId.set(reference.doc_id, { id: reference.doc_id, name: reference.doc_name, type: "document" })
        }
      })
    })
    return [...byId.values()]
  }, [messages])

  useEffect(() => {
    let live = true
    if (!sessionId) {
      setSession(null)
      setMessages([])
      setError("")
      setLoading(false)
      return () => { live = false }
    }
    if (newSessionRouteRef.current === Number(sessionId)) {
      newSessionRouteRef.current = null
      setLoading(false)
      return () => { live = false }
    }
    setMessages([])
    setLoading(true)
    setError("")
    void getChatSession(Number(sessionId)).then((loaded) => {
      if (!live) return
      setSession(loaded)
      setMessages(loaded.messages ?? [])
      upsertSession({ ...loaded, messages: undefined })
    }).catch((reason: unknown) => {
      if (live) setError(reason instanceof Error ? reason.message : "加载对话失败")
    }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [sessionId, upsertSession])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: sending ? "smooth" : "auto", block: "end" })
  }, [messages, sending])

  useEffect(() => () => abortRef.current?.abort(), [])

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const selected = Array.from(input.files ?? [])
    if (!selected.length) return
    setUploading(true)
    setError("")
    try {
      const uploaded = await Promise.all(selected.map((file) => uploadChatFile(file)))
      setFiles((current) => [...current, ...uploaded])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "文件上传失败")
    } finally {
      setUploading(false)
      input.value = ""
    }
  }

  const saveMessageHistory = useCallback(async (active: ChatSession, next: DisplayMessage[]) => {
    const apiMessages: ChatMessage[] = next.filter((message) => !message.streaming).map((message) => ({
      sender: message.sender,
      content: message.content,
      chunks: message.chunks,
      file_ids: message.file_ids,
      agent_steps: message.agent_steps,
    }))
    try {
      await updateChatSession(active.id, { topic: active.topic, messages: apiMessages })
    } catch {
      // The stream endpoint persists messages as well; this update keeps the UI snapshot in sync.
    }
  }, [])

  const send = async () => {
    const question = draft.trim()
    if ((!question && !files.length) || sending || uploading) return
    setError("")
    let active = session
    if (!active) {
      try {
        active = await createChatSession(question.slice(0, 48) || files[0]?.name || "新对话")
        setSession(active)
        upsertSession(active)
        newSessionRouteRef.current = active.id
        navigate(`/chat/${active.id}`, { replace: true })
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "创建对话失败")
        return
      }
    }
    if (question && active.topic === "新对话") {
      active = { ...active, topic: question.slice(0, 48) }
      setSession(active)
      upsertSession(active)
      void updateChatSession(active.id, { topic: active.topic }).catch(() => undefined)
    }

    const timestamp = new Date().toISOString()
    const userMessage: DisplayMessage = {
      sender: "user",
      content: question,
      created_time: timestamp,
      file_ids: files,
    }
    const assistantMessage: DisplayMessage = {
      sender: "assistant",
      content: "",
      created_time: timestamp,
      streaming: true,
      steps: [],
    }
    const nextMessages = [...messages, userMessage, assistantMessage]
    setMessages(nextMessages)
    setDraft("")
    setFiles([])
    setSending(true)
    setStreamLabel("正在准备…")
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const requestParams = {
        question: question || "请阅读附件并帮助我分析。",
        session_id: active.id,
        file_ids: userMessage.file_ids?.map((file) => file.id),
        send_history: sendHistory,
        effort,
        max_tool_rounds: 20,
      }
      if (mode === "rag") {
        const result = await chatOnce({ ...requestParams, agent_mode: false }, controller.signal)
        const answerReferences = result.references ?? []
        setMessages((current) => current.map((message, index) => index === current.length - 1
          ? { ...message, content: result.answer ?? "", chunks: answerReferences, streaming: false }
          : message))
      } else {
        for await (const event of chatStream({
          ...requestParams,
          agent_mode: true,
          agent_type: mode === "text2sql" ? "text2sql" : "general",
        }, controller.signal)) {
        if (event.type === "answer") {
          const answer = String(event.data.content ?? "")
          const refs = event.data.references
          const answerReferences = Array.isArray(refs) ? refs as ChatReference[] : []
          setMessages((current) => current.map((message, index) => index === current.length - 1
            ? { ...message, content: answer, chunks: answerReferences, streaming: false }
            : message))
          setStreamLabel("")
        } else if (event.type === "status" && event.data.type === "error") {
          throw new Error(String(event.data.message ?? "请求失败"))
        } else if (event.type === "status" && event.data.type === "cancelled") {
          setMessages((current) => current.map((message, index) => index === current.length - 1
            ? { ...message, content: "已停止生成。", streaming: false }
            : message))
        } else if (event.type === "status" && event.data.type === "done") {
          const outputFiles = Array.isArray(event.data.files) ? event.data.files as ChatFile[] : []
          const agentSteps = Array.isArray(event.data.steps) ? event.data.steps as Record<string, unknown>[] : undefined
          setMessages((current) => current.map((message, index) => index === current.length - 1
            ? { ...message, file_ids: outputFiles.length ? outputFiles : message.file_ids, agent_steps: agentSteps }
            : message))
        } else if (event.type === "status" && event.data.type === "persisted") {
          setMessages((current) => current.map((message, index) => index === current.length - 1
            ? { ...message, id: Number(event.data.message_id) || message.id }
            : message))
        } else {
          setStreamLabel("")
          const statusText = event.type === "thought" ? `思考：${String(event.data.content ?? "")}`
            : event.type === "tool_call" ? `调用工具：${String(event.data.name ?? "工具")}`
              : event.type === "tool_result" ? String(event.data.summary ?? "工具执行完成")
                : String(event.data.message ?? event.data.type ?? "正在处理")
          setStreamLabel(statusText)
          setMessages((current) => current.map((item, index) => index === current.length - 1
            ? { ...item, steps: [...(item.steps ?? []), `${event.type}: ${String(event.data.content ?? event.data.name ?? event.data.summary ?? event.data.message ?? event.data.type ?? "处理中")}`] }
            : item))
        }
        }
        setMessages((current) => current.map((message, index) => index === current.length - 1
          ? { ...message, streaming: false }
          : message))
      }
    } catch (reason) {
      if (controller.signal.aborted) {
        setDraft(question)
        setFiles(userMessage.file_ids ?? [])
        setMessages((current) => current.map((message, index) => index === current.length - 1
          ? { ...message, content: message.content || "已停止生成。", streaming: false }
          : message))
      } else {
        const message = reason instanceof Error ? reason.message : "发送失败"
        setError(message)
        setDraft(question)
        setFiles(userMessage.file_ids ?? [])
        setMessages((current) => current.map((item, index) => index === current.length - 1
          ? { ...item, content: message, streaming: false, error: true }
          : item))
      }
    } finally {
      abortRef.current = null
      setSending(false)
      setStreamLabel("")
      const finalMessages = await new Promise<DisplayMessage[]>((resolve) => {
        setMessages((current) => { resolve(current); return current })
      })
      await saveMessageHistory(active, finalMessages)
      upsertSession({ ...active, topic: active.topic || question.slice(0, 48), updated_time: new Date().toISOString() })
    }
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void send()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  }

  const stop = () => {
    abortRef.current?.abort()
    if (session?.id) void cancelChat(session.id).catch(() => undefined)
  }

  return (
    <div className="relative flex h-[calc(100svh-68px)] min-h-[520px] min-w-0">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-3">
        <div className="min-w-0"><h1 className="truncate text-sm font-medium text-slate-800">{session?.topic || "新对话"}</h1><p className="mt-0.5 text-[11px] text-slate-400">{session?.created_time ? `创建于 ${formatDate(session.created_time)}` : "知识探索与智能协作"}</p></div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={sendHistory} onChange={(event) => { setSendHistory(event.target.checked); localStorage.setItem(HISTORY_KEY, String(event.target.checked)) }} className="accent-sky-700" />携带历史</label>
          <label className="flex items-center gap-1">模式 <span className="relative"><select value={mode} onChange={(event) => { const value = event.target.value as ChatMode; setMode(value); localStorage.setItem(MODE_KEY, value) }} className="h-8 appearance-none rounded-md border border-slate-200 bg-white py-1 pr-6 pl-2 text-xs outline-none focus:border-sky-400"><option value="general">智能助手</option><option value="rag">知识问答</option><option value="text2sql">数据分析</option></select><ChevronDown className="pointer-events-none absolute top-1/2 right-1.5 size-3 -translate-y-1/2" /></span></label>
          {mode !== "rag" && <label className="flex items-center gap-1">思考<select value={effort} onChange={(event) => setEffort(event.target.value)} className="h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs outline-none focus:border-sky-400"><option value="off">关闭</option><option value="low">低</option><option value="medium">中</option><option value="high">高</option></select></label>}
          <Button variant="ghost" size="icon-sm" title={workPanelOpen ? "关闭工作面板" : "打开工作面板"} onClick={() => setWorkPanelOpen((open) => !open)}><PanelRightOpen className="size-4" /></Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8">
        {loading ? <div className="flex flex-1 items-center justify-center text-sm text-slate-400"><LoaderCircle className="mr-2 size-4 animate-spin" />正在载入对话…</div> : null}
        {!loading && !sessionId && !messages.length && <div className="flex flex-1 flex-col items-center justify-center pb-12 text-center"><div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-800"><Bot className="size-7" /></div><h2 className="text-2xl font-semibold tracking-tight">今天想探索什么？</h2><p className="mt-2 max-w-md text-sm leading-6 text-slate-500">向智能助手提问，或切换到知识问答，基于你的知识库寻找答案。</p></div>}
        {!loading && sessionId && !messages.length && <div className="flex flex-1 items-center justify-center text-sm text-slate-400">{error || "这段对话还没有消息。"}</div>}
        <div className="mx-auto w-full max-w-3xl space-y-7">
          {messages.map((message, index) => <article key={`${message.id ?? message.created_time ?? index}-${index}`} className={cn("flex gap-3", message.sender === "user" && "flex-row-reverse")}>
            <div className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", message.sender === "user" ? "bg-sky-100 text-sky-800" : "bg-slate-100 text-slate-700")}>{message.sender === "user" ? <UserRound className="size-4" /> : <Bot className="size-4" />}</div>
            <div className={cn("min-w-0 max-w-[85%]", message.sender === "user" && "text-right")}>
              <div className={cn("rounded-2xl px-4 py-3 text-left text-sm leading-7", message.sender === "user" ? "bg-[#163b62] text-white" : "bg-white text-slate-800 ring-1 ring-slate-200/80")}>
                {message.content && (message.sender === "user"
                  ? <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  : <div className="break-words [&_a]:text-sky-700 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:my-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:my-3 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:mb-3 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3 [&_pre]:text-slate-100 [&_table]:my-3 [&_table]:w-full [&_td]:border [&_td]:border-slate-200 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-1.5 [&_ul]:my-2"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div>)}
                {message.file_ids?.map((file) => <span key={file.id} className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-xs"><FileText className="size-3" />{file.name}</span>)}
                {message.steps?.length ? <details className="mb-2 text-xs text-slate-500"><summary className="cursor-pointer">执行过程（{message.steps.length}）</summary><ol className="mt-2 space-y-1 pl-4">{message.steps.map((step, stepIndex) => <li key={stepIndex}>{step}</li>)}</ol></details> : null}
                {message.chunks?.length ? <details className="mt-3 border-t border-slate-200 pt-2 text-xs text-slate-600"><summary className="cursor-pointer">引用资料（{message.chunks.length}）</summary><div className="mt-2 space-y-2">{message.chunks.map((ref) => <div key={`${ref.doc_id}-${ref.ref_index}`}><div className="font-medium text-sky-800">[{ref.ref_index}] {ref.doc_name}</div><p className="mt-0.5 line-clamp-2 text-slate-500">{ref.content_preview}</p></div>)}</div></details> : null}
                {message.streaming && !message.content && <span className="inline-flex items-center gap-2 text-slate-400"><LoaderCircle className="size-4 animate-spin" />{streamLabel || "正在思考…"}</span>}
              </div>
              <div className="mt-1 px-1 text-[10px] text-slate-400">{formatDate(message.created_time)}</div>
            </div>
          </article>)}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="border-t border-slate-200/80 bg-white px-5 py-4 sm:px-8">
        {error && <p role="alert" className="mx-auto mb-2 max-w-3xl text-xs text-red-600">{error}</p>}
        <div className="mx-auto max-w-3xl">
          {files.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{files.map((file) => <span key={file.id} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600"><FileText className="size-3.5" />{file.name}<button onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))} aria-label={`移除${file.name}`} className="text-slate-400 hover:text-red-500">×</button></span>)}</div>}
          <form onSubmit={onSubmit} className="rounded-2xl border border-slate-200 bg-white shadow-sm transition focus-within:border-sky-300 focus-within:ring-4 focus-within:ring-sky-500/5">
            <textarea ref={textareaRef} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onKeyDown} disabled={loading} rows={3} placeholder={mode === "rag" ? "向知识库提问…（Enter 发送，Shift+Enter 换行）" : mode === "text2sql" ? "描述你想分析的数据…（Enter 发送，Shift+Enter 换行）" : "将任务交给智能助手…（Enter 发送，Shift+Enter 换行）"} className="block max-h-48 min-h-20 w-full resize-y bg-transparent px-4 pt-3 text-sm leading-6 outline-none placeholder:text-slate-400" />
            <div className="flex items-center justify-between px-3 pb-2.5"><div className="flex items-center gap-1"><input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleUpload} /><button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading || sending} title="添加附件" className="flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"><Paperclip className="size-4" /></button>{uploading && <span className="text-xs text-slate-400">正在上传附件…</span>}<span className="ml-1 text-[11px] text-slate-400">{mode === "general" ? "智能助手" : mode === "text2sql" ? "数据分析" : "知识问答"}</span></div>
              {sending ? <Button type="button" onClick={stop} size="icon" className="size-8 rounded-lg bg-slate-800 text-white hover:bg-slate-700" aria-label="停止生成"><Square className="size-3.5 fill-current" /></Button> : <Button type="submit" disabled={uploading || (!draft.trim() && !files.length)} size="icon" className="size-8 rounded-lg bg-[#163b62] text-white hover:bg-[#204e79]" aria-label="发送"><Send className="size-4" /></Button>}
            </div>
          </form>
          <p className="mt-2 text-center text-[10px] text-slate-400">AI 生成的内容可能不准确，请结合来源核实。</p>
        </div>
      </div>
      </section>
      {workPanelOpen && <ChatWorkPanel files={sessionFiles} sessionId={sessionId} onClose={() => setWorkPanelOpen(false)} />}
    </div>
  )
}
