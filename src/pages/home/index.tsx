import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  ArrowRight,
  AudioLines,
  FileImage,
  FileText,
  FolderOpen,
  Image,
  MessageSquareText,
  PanelsTopLeft,
  Sparkles,
} from "lucide-react"

import { getDirectories, getDocuments, type DirectoryItem, type DocumentDetails } from "@/api/chat-workspace"
import { Button } from "@/components/ui/button"

function countDirectories(directories: DirectoryItem[]): number {
  return directories.reduce((count, directory) => count + 1 + countDirectories(directory.children ?? []), 0)
}

function formatDate(value?: string) {
  if (!value) return "最近更新"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "最近更新"
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" }).format(date)
}

function getFileKind(file: DocumentDetails) {
  const ext = file.name.split(".").pop()?.toLowerCase()
  if (file.type === "image" || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext ?? "")) return "图片"
  if (["media", "audio", "video"].includes(file.type ?? "") || ["mp3", "wav", "mp4", "mov"].includes(ext ?? "")) return "音视频"
  if (file.type === "pdf" || ext === "pdf") return "PDF 文档"
  if (file.type === "markdown" || ext === "md") return "Markdown"
  if (["spreadsheet", "excel"].includes(file.type ?? "") || ["xlsx", "xls", "csv"].includes(ext ?? "")) return "表格"
  return file.type || "文件"
}

export function HomePage() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState<DocumentDetails[]>([])
  const [documentCount, setDocumentCount] = useState<number | null>(null)
  const [directoryCount, setDirectoryCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    void Promise.all([getDocuments({ page: 1, size: 6 }), getDirectories()])
      .then(([documentResult, directories]) => {
        if (!active) return
        setDocuments(documentResult.items ?? [])
        setDocumentCount(documentResult.total ?? 0)
        setDirectoryCount(countDirectories(directories ?? []))
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "工作空间数据加载失败")
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  return (
    <div className="h-[calc(100svh-68px)] overflow-y-auto bg-[#f8f9fb] px-6 py-7 text-slate-900 sm:px-10 sm:py-9">
      <div className="mx-auto max-w-6xl space-y-7">
        <section className="relative overflow-hidden rounded-3xl bg-[#102c49] px-7 py-8 text-white shadow-sm sm:px-10 sm:py-10">
          <div className="pointer-events-none absolute -top-24 right-12 size-72 rounded-full bg-sky-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -right-16 -bottom-36 size-80 rounded-full bg-indigo-400/15 blur-3xl" />
          <div className="relative max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-sky-100"><Sparkles className="size-3.5" />多模态文件工作台</div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">让文件成为可探索的知识</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">集中管理文档、图片、表格与音视频，通过智能对话检索内容、梳理信息并发现关联。</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button onClick={() => navigate("/files")} className="h-10 bg-white px-4 text-slate-900 hover:bg-slate-100">打开文件空间<ArrowRight className="size-4" /></Button>
              <Button onClick={() => navigate("/chat")} variant="outline" className="h-10 border-white/25 bg-white/5 px-4 text-white hover:bg-white/10 hover:text-white"><MessageSquareText className="size-4" />开始对话</Button>
            </div>
          </div>
          <div className="relative mt-9 grid max-w-lg grid-cols-3 gap-2 sm:absolute sm:right-10 sm:bottom-10 sm:mt-0 sm:w-[310px]">
            <div className="flex h-20 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/5"><FileText className="mb-1 size-5 text-sky-200" /><span className="text-[11px] text-slate-300">文档</span></div>
            <div className="flex h-20 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/5"><Image className="mb-1 size-5 text-violet-200" /><span className="text-[11px] text-slate-300">图像</span></div>
            <div className="flex h-20 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/5"><AudioLines className="mb-1 size-5 text-emerald-200" /><span className="text-[11px] text-slate-300">音视频</span></div>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <button onClick={() => navigate("/files")} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-sm">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><FolderOpen className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">文件与目录</span><span className="mt-1 block text-xs text-slate-500">按目录管理和预览多种格式的文件</span></span>
            <ArrowRight className="size-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-sky-600" />
          </button>
          <button onClick={() => navigate("/chat")} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-sm">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><MessageSquareText className="size-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">智能对话</span><span className="mt-1 block text-xs text-slate-500">围绕知识库提问，整理和分析文件内容</span></span>
            <ArrowRight className="size-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
          </button>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><PanelsTopLeft className="size-4" />知识文件</div><p className="mt-3 text-2xl font-semibold tracking-tight">{loading ? "—" : documentCount?.toLocaleString("zh-CN") ?? "—"}</p><p className="mt-1 text-xs text-slate-400">已纳入工作空间</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><FolderOpen className="size-4" />文件目录</div><p className="mt-3 text-2xl font-semibold tracking-tight">{loading ? "—" : directoryCount?.toLocaleString("zh-CN") ?? "—"}</p><p className="mt-1 text-xs text-slate-400">支持多层级组织</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><FileImage className="size-4" />多模态内容</div><div className="mt-3 flex flex-wrap gap-1.5"><span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600">文本与 Markdown</span><span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600">PDF 与 Office</span><span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600">图片与音视频</span></div><p className="mt-2 text-xs text-slate-400">按文件类型预览与处理</p></div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div><h2 className="text-sm font-semibold">最近文件</h2><p className="mt-1 text-xs text-slate-500">工作空间中最近更新的内容</p></div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/files")}>查看全部<ArrowRight className="size-3.5" /></Button>
          </div>
          {error ? <div role="alert" className="px-5 py-8 text-center text-sm text-red-600">{error}</div>
            : loading ? <div className="px-5 py-8 text-center text-sm text-slate-400">正在加载最近文件…</div>
              : documents.length ? <div className="divide-y divide-slate-100 sm:grid sm:grid-cols-2 sm:divide-y-0 sm:gap-x-6 sm:px-5">{documents.map((file) => <button key={file.id} onClick={() => window.open(`/preview/${encodeURIComponent(file.id)}`, "_blank", "noopener,noreferrer")} className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50 sm:px-0">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-sky-700"><FileText className="size-4" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-700">{file.title || file.name}</span><span className="mt-1 block text-[11px] text-slate-400">{getFileKind(file)} · {formatDate(file.updated_time || file.created_time)}</span></span>
                <ArrowRight className="size-3.5 shrink-0 text-slate-300" />
              </button>)}</div>
                : <div className="flex flex-col items-center px-5 py-9 text-center"><FileText className="mb-2 size-6 text-slate-300" /><p className="text-sm text-slate-600">还没有文件</p><p className="mt-1 text-xs text-slate-400">上传文件后，会在这里显示最近内容</p><Button variant="outline" size="sm" className="mt-4" onClick={() => navigate("/files")}>前往文件空间</Button></div>}
        </section>
      </div>
    </div>
  )
}
