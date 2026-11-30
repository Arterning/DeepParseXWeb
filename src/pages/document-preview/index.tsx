import { useEffect, useRef, useState } from "react"
import { useParams } from "react-router-dom"
import { Download, FileText, LoaderCircle } from "lucide-react"

import { downloadDocument, getDocument, getDocumentPages, type DocumentDetails } from "@/api/chat-workspace"
import { MarkdownContent } from "@/components/markdown-content"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"

export function DocumentPreviewPage() {
  const { theme } = useTheme()
  const { id } = useParams()
  const documentId = Number(id)
  const [document, setDocument] = useState<DocumentDetails | null>(null)
  const [content, setContent] = useState("")
  const [loading, setLoading] = useState(true)
  const [pageLoading, setPageLoading] = useState(false)
  const [error, setError] = useState("")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const pageTextAvailable = useRef(false)

  useEffect(() => {
    if (!Number.isFinite(documentId) || documentId <= 0) {
      setError("文件 ID 无效")
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError("")
    setDocument(null)
    setContent("")
    setPage(1)
    pageTextAvailable.current = false
    void getDocument(documentId, controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) return
        setDocument(detail)
        if (!pageTextAvailable.current) setContent(detail.content ?? "")
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "文件内容加载失败")
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [documentId])

  useEffect(() => {
    if (!Number.isFinite(documentId) || documentId <= 0) return
    const controller = new AbortController()
    setPageLoading(true)
    void getDocumentPages(documentId, page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setTotalPages(result.total ?? 0)
        const pageText = result.items?.[0]?.text
        if (pageText) {
          pageTextAvailable.current = true
          setContent(pageText)
        }
      })
      .catch(() => { if (!controller.signal.aborted) setTotalPages(0) })
      .finally(() => { if (!controller.signal.aborted) setPageLoading(false) })
    return () => controller.abort()
  }, [documentId, page])

  const previewUrl = document?.file
    ? `${import.meta.env.VITE_API_BASE_URL || "http://172.16.1.16:8001"}/api/v1/sys/docs/preview/${encodeURI(document.file)}`
    : ""
  const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
  const htmlContent = document?.html || content
  const themedHtml = isDark
    ? htmlContent.includes("</head>")
      ? htmlContent.replace(/<\/head>/i, '<style>html{color-scheme:dark}body{background:#0f172a!important;color:#e2e8f0!important}body *:not(svg):not(path){color:#e2e8f0!important;border-color:#334155!important}a{color:#7dd3fc!important}</style></head>')
      : `<style>html{color-scheme:dark}body{background:#0f172a!important;color:#e2e8f0!important}body *:not(svg):not(path){color:#e2e8f0!important;border-color:#334155!important}a{color:#7dd3fc!important}</style>${htmlContent}`
    : htmlContent

  return (
    <main className="flex h-svh flex-col bg-[#f8f9fb] text-slate-900">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-5 sm:px-8">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><FileText className="size-4.5" /></span>
        <div className="min-w-0 flex-1"><h1 className="truncate text-sm font-semibold">{document?.title || document?.name || "文件预览"}</h1><p className="mt-0.5 text-[11px] text-slate-400">{document?.type || "正在读取文件…"}</p></div>
        {document && <Button variant="outline" size="sm" onClick={() => void downloadDocument(document.id, document.title || document.name)}><Download className="size-3.5" />下载</Button>}
      </header>

      <section className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="mx-auto min-h-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {loading || pageLoading ? <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-400"><LoaderCircle className="mr-2 size-4 animate-spin" />正在加载文件内容…</div>
            : error ? <div role="alert" className="flex min-h-[50vh] items-center justify-center text-sm text-red-600">{error}</div>
              : document?.html || document?.type === "html" || document?.type === "rss_article" ? <iframe title={document.title || document.name} srcDoc={themedHtml} sandbox="allow-same-origin allow-popups" className="h-[calc(100svh-144px)] min-h-[60vh] w-full rounded-lg border border-slate-200 bg-white" />
                : content ? <div className="document-preview-content break-words whitespace-pre-wrap text-slate-800"><MarkdownContent content={content} /></div>
                  : previewUrl ? <iframe title={document?.title || document?.name || "文件预览"} src={previewUrl} className="h-[calc(100svh-144px)] min-h-[60vh] w-full rounded-lg border border-slate-200 bg-white" />
                    : <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-400">该文件暂无可预览内容</div>}
        </div>
      </section>

      {totalPages > 1 && <footer className="flex h-14 shrink-0 items-center justify-center gap-4 border-t border-slate-200 bg-white text-sm text-slate-500">
        <Button variant="outline" size="sm" disabled={page <= 1 || pageLoading} onClick={() => setPage((current) => Math.max(1, current - 1))}>上一页</Button>
        <span>{page} / {totalPages}</span>
        <Button variant="outline" size="sm" disabled={page >= totalPages || pageLoading} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>下一页</Button>
      </footer>}
    </main>
  )
}
