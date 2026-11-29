import { useEffect, useMemo, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import {
  ArrowDownToLine,
  ArrowUpRight,
  ChevronRight,
  File,
  Folder,
  LoaderCircle,
  Monitor,
  PanelRightClose,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { getDirectories, getDocument, ensureBrowserRuntime, downloadDocument, type BrowserRuntime, type DirectoryItem, type DocumentDetails } from "@/api/chat-workspace"
import type { ChatFile } from "@/api/chat"

type PanelTab = "start" | "files" | "browser" | `file:${number}`

interface Props {
  files: ChatFile[]
  sessionId?: string
  onClose: () => void
}

interface DirectoryPath {
  name: string
  path: string
}

function directoryIndex(directories: DirectoryItem[]): Map<number, DirectoryPath> {
  const result = new Map<number, DirectoryPath>()
  const visit = (items: DirectoryItem[], parent = "") => items.forEach((item) => {
    const path = parent ? `${parent} / ${item.name}` : item.name
    result.set(item.id, { name: item.name, path })
    visit(item.children ?? [], path)
  })
  visit(directories)
  return result
}

export function ChatWorkPanel({ files, sessionId, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<PanelTab>("start")
  const [tabs, setTabs] = useState<number[]>([])
  const [directories, setDirectories] = useState<Map<number, DirectoryPath>>(new Map())
  const [details, setDetails] = useState<Map<number, DocumentDetails>>(new Map())
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [search, setSearch] = useState("")
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [fileError, setFileError] = useState("")
  const [browser, setBrowser] = useState<BrowserRuntime | null>(null)
  const [browserError, setBrowserError] = useState("")
  const [browserLoading, setBrowserLoading] = useState(false)
  const [browserRetry, setBrowserRetry] = useState(0)
  const [frameLoading, setFrameLoading] = useState(false)
  const [frameKey, setFrameKey] = useState(0)
  const [downloadError, setDownloadError] = useState("")

  useEffect(() => {
    setTabs([])
    setActiveTab((current) => current.startsWith("file:") ? "start" : current)
  }, [sessionId])

  useEffect(() => {
    let live = true
    if (!files.length) {
      setDirectories(new Map())
      setDetails(new Map())
      setExpanded(new Set())
      setLoadingFiles(false)
      return () => { live = false }
    }
    setLoadingFiles(true)
    setFileError("")
    void Promise.all([
      getDirectories(),
      Promise.all(files.map((file) => getDocument(file.id).catch(() => null))),
    ]).then(([dirs, docs]) => {
      if (!live) return
      const dirMap = directoryIndex(dirs)
      const docMap = new Map<number, DocumentDetails>()
      files.forEach((file, index) => {
        const doc = docs[index]
        if (doc) docMap.set(file.id, doc)
      })
      setDirectories(dirMap)
      setDetails(docMap)
      setExpanded(new Set([...docMap.values()].flatMap((doc) => doc.doc_dir_id ? [doc.doc_dir_id] : [])))
    }).catch((reason: unknown) => {
      if (live) setFileError(reason instanceof Error ? reason.message : "文件目录加载失败")
    }).finally(() => { if (live) setLoadingFiles(false) })
    return () => { live = false }
  }, [files.map((file) => file.id).join(",")])

  useEffect(() => {
    if (activeTab !== "browser" || browser || browserLoading) return
    setBrowserLoading(true)
    setBrowserError("")
    void ensureBrowserRuntime().then((runtime) => {
      setFrameLoading(true)
      setBrowser(runtime)
    }).catch((reason: unknown) => {
      setBrowserError(reason instanceof Error ? reason.message : "浏览器 Runtime 启动失败")
    }).finally(() => setBrowserLoading(false))
  }, [activeTab, browser, browserLoading, browserRetry])

  const fileRows = useMemo(() => files.map((file) => {
    const detail = details.get(file.id)
    const dir = detail?.doc_dir_id ? directories.get(detail.doc_dir_id) : undefined
    return {
      id: file.id,
      name: detail?.title || detail?.name || file.name || `文件 #${file.id}`,
      path: dir?.path,
      dirId: detail?.doc_dir_id,
      type: detail?.type || file.type,
    }
  }).filter((file) => file.name.toLowerCase().includes(search.trim().toLowerCase())), [files, details, directories, search])

  const folders = useMemo(() => {
    const ids = new Set(fileRows.flatMap((file) => file.dirId ? [file.dirId] : []))
    const result: { id: number; name: string; path: string }[] = []
    ids.forEach((id) => {
      const directory = directories.get(id)
      if (directory) result.push({ id, ...directory })
    })
    return result.sort((a, b) => a.path.localeCompare(b.path, "zh-Hans-CN"))
  }, [fileRows, directories])

  const openFile = (id: number) => {
    setTabs((current) => current.includes(id) ? current : [...current, id])
    setActiveTab(`file:${id}`)
  }

  const closeFile = (id: number) => {
    setTabs((current) => current.filter((item) => item !== id))
    if (activeTab === `file:${id}`) setActiveTab("files")
  }

  const activeFileId = activeTab.startsWith("file:") ? Number(activeTab.slice(5)) : null
  const activeFile = activeFileId ? fileRows.find((file) => file.id === activeFileId) : undefined
  const activeDetail = activeFileId ? details.get(activeFileId) : undefined

  return (
    <aside className="flex h-full min-h-0 w-[min(44%,620px)] min-w-[340px] max-w-[620px] shrink-0 flex-col border-l border-slate-200 bg-white max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[min(92vw,620px)] max-lg:shadow-2xl">
      <header className="flex h-11 shrink-0 items-stretch border-b border-slate-200">
        <button onClick={() => setActiveTab("start")} className={`flex shrink-0 items-center gap-1.5 border-r border-slate-100 px-3 text-xs ${activeTab === "start" ? "bg-slate-50 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`} title="开始"><Plus className="size-3.5" />开始</button>
        <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto">
          <button onClick={() => setActiveTab("files")} className={`flex shrink-0 items-center gap-1.5 border-r border-slate-100 px-3 text-xs ${activeTab === "files" ? "bg-slate-50 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}><Folder className="size-3.5" />文件目录</button>
          <button onClick={() => setActiveTab("browser")} className={`flex shrink-0 items-center gap-1.5 border-r border-slate-100 px-3 text-xs ${activeTab === "browser" ? "bg-slate-50 text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}><Monitor className="size-3.5" />浏览器</button>
          {tabs.map((id) => <div key={id} className={`flex max-w-40 shrink-0 items-center border-r border-slate-100 ${activeTab === `file:${id}` ? "bg-slate-50 text-slate-900" : "text-slate-500"}`}>
            <button onClick={() => setActiveTab(`file:${id}`)} className="truncate px-3 text-xs" title={fileRows.find((file) => file.id === id)?.path || fileRows.find((file) => file.id === id)?.name}>{fileRows.find((file) => file.id === id)?.name ?? `文件 #${id}`}</button>
            <button onClick={() => closeFile(id)} className="mr-1 rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="关闭文件"><X className="size-3" /></button>
          </div>)}
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} className="m-1 shrink-0" aria-label="关闭工作面板"><PanelRightClose className="size-4" /></Button>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden">
        {activeTab === "start" && <div className="flex h-full items-start justify-center overflow-auto p-6"><div className="w-full max-w-sm space-y-3 pt-5"><p className="px-1 text-xs text-slate-400">打开一个面板</p>
          <button onClick={() => setActiveTab("files")} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-4 text-left hover:bg-slate-50"><span className="flex size-9 items-center justify-center rounded-lg bg-slate-100"><Folder className="size-4" /></span><span><span className="block text-sm font-medium">文件目录</span><span className="mt-1 block text-xs text-slate-500">浏览当前对话涉及的文件</span></span></button>
          <button onClick={() => setActiveTab("browser")} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-4 text-left hover:bg-slate-50"><span className="flex size-9 items-center justify-center rounded-lg bg-slate-100"><Monitor className="size-4" /></span><span><span className="block text-sm font-medium">浏览器</span><span className="mt-1 block text-xs text-slate-500">查看 Agent 的浏览器画面</span></span></button>
        </div></div>}

        {activeTab === "files" && <section className="flex h-full min-h-0 flex-col">
          <label className="relative mx-3 my-3 block"><Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索当前对话的文件" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-sky-400" /></label>
          {fileError && <p className="px-4 pb-2 text-xs text-red-600">{fileError}</p>}
          {loadingFiles ? <div className="flex flex-1 items-center justify-center text-xs text-slate-400"><LoaderCircle className="mr-2 size-4 animate-spin" />正在加载文件目录…</div> :
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
              {!fileRows.length ? <div className="px-3 py-8 text-center text-xs leading-5 text-slate-400">{search ? "没有匹配的文件" : "当前对话还没有附件或引用文件"}</div> : <>
                {folders.map((folder) => <div key={folder.id}>
                  <button onClick={() => setExpanded((current) => { const next = new Set(current); next.has(folder.id) ? next.delete(folder.id) : next.add(folder.id); return next })} className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-xs font-medium text-slate-600 hover:bg-slate-50"><ChevronRight className={`size-3.5 transition ${expanded.has(folder.id) || search ? "rotate-90" : ""}`} /><Folder className="size-4 text-amber-500" /><span className="truncate">{folder.name}</span></button>
                  {(expanded.has(folder.id) || search) && fileRows.filter((file) => file.dirId === folder.id).map((file) => <FileRow key={file.id} file={file} onOpen={openFile} onDownload={async () => { try { await downloadDocument(file.id, file.name) } catch (reason) { setDownloadError(reason instanceof Error ? reason.message : "下载失败") } }} />)}
                </div>)}
                {fileRows.filter((file) => !file.dirId || !directories.has(file.dirId)).map((file) => <FileRow key={file.id} file={file} onOpen={openFile} onDownload={async () => { try { await downloadDocument(file.id, file.name) } catch (reason) { setDownloadError(reason instanceof Error ? reason.message : "下载失败") } }} />)}
              </>}
              {downloadError && <p className="px-2 pt-2 text-xs text-red-600">{downloadError}</p>}
            </div>}
        </section>}

        {activeTab === "browser" && <section className="flex h-full min-h-0 flex-col">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-100 px-4"><div className="flex min-w-0 items-center gap-2"><span className={`size-2 rounded-full ${browserError ? "bg-red-500" : browserLoading || frameLoading ? "bg-amber-500" : browser ? "bg-emerald-500" : "bg-slate-300"}`} /><div className="min-w-0"><p className="text-xs font-semibold">浏览器 Runtime</p><p className="truncate text-[10px] text-slate-400">{browserError ? "连接失败" : browserLoading ? "正在启动" : browser ? "画面已连接" : "尚未启动"}</p></div></div>
            {browser && <div className="flex items-center gap-1"><Button variant="ghost" size="icon-sm" title="刷新画面" onClick={() => { setFrameLoading(true); setFrameKey((key) => key + 1) }}><RefreshCw className="size-3.5" /></Button><Button variant="ghost" size="icon-sm" title="在新窗口打开" onClick={() => window.open(browser.viewer_url, "_blank", "noopener,noreferrer")}><ArrowUpRight className="size-3.5" /></Button></div>}
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-950">
            {browserError ? <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center text-sm text-red-300"><p>{browserError}</p><Button variant="secondary" size="sm" onClick={() => { setBrowserError(""); setBrowserRetry((value) => value + 1) }}>重试</Button></div> : browserLoading ? <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-300"><LoaderCircle className="size-4 animate-spin" />正在启动浏览器 Runtime…</div> : browser ? <><iframe key={frameKey} src={browser.viewer_url} title="Browser Runtime" allow="clipboard-read; clipboard-write" onLoad={() => setFrameLoading(false)} className="size-full border-0" />{frameLoading && <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 text-xs text-slate-200"><LoaderCircle className="mr-2 size-4 animate-spin" />连接画面…</div>}<span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] text-white">只读画面</span></> : <div className="flex h-full items-center justify-center text-xs text-slate-400">正在准备浏览器 Runtime…</div>}
          </div>
        </section>}

        {activeFile && <FilePreview file={activeFile} detail={activeDetail} onDownload={() => downloadDocument(activeFile.id, activeFile.name).catch((reason: unknown) => setDownloadError(reason instanceof Error ? reason.message : "下载失败"))} />}
      </div>
    </aside>
  )
}

function FileRow({ file, onOpen, onDownload }: { file: { id: number; name: string; path?: string; type?: string }; onOpen: (id: number) => void; onDownload: () => void }) {
  return <div className="group flex h-9 items-center gap-2 rounded-lg pl-8 pr-2 hover:bg-slate-50"><button onClick={() => onOpen(file.id)} title={file.path || file.name} className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-slate-600"><File className="size-3.5 shrink-0 text-slate-400" /><span className="truncate">{file.name}</span></button><button onClick={onDownload} title="下载" className="rounded p-1 text-slate-400 opacity-0 hover:bg-white hover:text-slate-700 group-hover:opacity-100"><ArrowDownToLine className="size-3.5" /></button></div>
}

function FilePreview({ file, detail, onDownload }: { file: { id: number; name: string; path?: string; type?: string }; detail?: DocumentDetails; onDownload: () => void }) {
  const [loading, setLoading] = useState(!detail)
  const [resolved, setResolved] = useState<DocumentDetails | undefined>(detail)
  const [error, setError] = useState("")
  useEffect(() => {
    if (detail) { setResolved(detail); setLoading(false); return }
    let live = true
    setLoading(true)
    setError("")
    void getDocument(file.id).then((doc) => { if (live) setResolved(doc) }).catch((reason: unknown) => { if (live) setError(reason instanceof Error ? reason.message : "文件详情加载失败") }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [file.id, detail])

  return <section className="flex h-full min-h-0 flex-col">
    <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-100 px-4"><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-700">{file.name}</p><p className="truncate text-[10px] text-slate-400">{file.path}</p></div><Button variant="ghost" size="icon-sm" title="下载文件" onClick={onDownload}><ArrowDownToLine className="size-3.5" /></Button></div>
    {loading ? <div className="flex flex-1 items-center justify-center text-xs text-slate-400"><LoaderCircle className="mr-2 size-4 animate-spin" />正在读取文件…</div> : error ? <p className="p-4 text-xs text-red-600">{error}</p> : <div className="min-h-0 flex-1 overflow-auto p-5"><h2 className="mb-3 text-lg font-semibold">{resolved?.title || resolved?.name || file.name}</h2>{resolved?.desc && <p className="mb-4 text-sm text-slate-500">{resolved.desc}</p>}{resolved?.content ? <div className="text-sm leading-7 [&_a]:text-sky-700 [&_a]:underline [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_h1]:my-4 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:my-3 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-3 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3 [&_pre]:text-slate-100"><ReactMarkdown remarkPlugins={[remarkGfm]}>{resolved.content}</ReactMarkdown></div> : <p className="text-sm text-slate-400">此文件没有可预览的文本内容，请下载后查看。</p>}</div>}
  </section>
}
