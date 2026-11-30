import { useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, FileSearch, LoaderCircle, Search } from "lucide-react"

import { searchDocuments, type DocumentSearchResult } from "@/api/chat-workspace"
import { Input } from "@/components/ui/input"

const PAGE_SIZE = 8

export function FileSearchBox() {
  const rootRef = useRef<HTMLDivElement>(null)
  const [keyword, setKeyword] = useState("")
  const [results, setResults] = useState<DocumentSearchResult["items"]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [focused, setFocused] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const query = keyword.trim()

  useEffect(() => {
    if (!query) {
      setResults([])
      setTotal(0)
      setError("")
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setResults([])
    setError("")
    const timer = window.setTimeout(() => {
      void searchDocuments(query, page, PAGE_SIZE, controller.signal)
        .then((result) => {
          setResults(result.items ?? [])
          setTotal(result.total ?? 0)
        })
        .catch((reason: unknown) => {
          if (!controller.signal.aborted) {
            setResults([])
            setTotal(0)
            setError(reason instanceof Error ? reason.message : "文件搜索失败")
          }
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [query, page])

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setFocused(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setFocused(false) }
    window.addEventListener("pointerdown", closeOnOutsideClick)
    window.addEventListener("keydown", closeOnEscape)
    return () => {
      window.removeEventListener("pointerdown", closeOnOutsideClick)
      window.removeEventListener("keydown", closeOnEscape)
    }
  }, [])

  const openDocument = (id: number) => {
    window.open(`/preview/${encodeURIComponent(id)}`, "_blank", "noopener,noreferrer")
    setFocused(false)
  }

  return (
    <div ref={rootRef} className="relative mx-auto w-full max-w-[520px] flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-slate-400" />
      <Input
        value={keyword}
        onChange={(event) => { setKeyword(event.target.value); setPage(1) }}
        onFocus={() => setFocused(true)}
        onKeyDown={(event) => { if (event.key === "Enter") setFocused(true) }}
        placeholder="搜索文件内容或名称"
        aria-label="搜索文件"
        aria-expanded={focused && Boolean(query)}
        className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-10 pr-10 text-sm focus-visible:bg-white"
      />
      {loading && <LoaderCircle className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 animate-spin text-slate-400" />}

      {focused && query && <div className="absolute top-[calc(100%+8px)] right-0 left-0 z-[80] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-[11px] font-medium text-slate-400"><span>文件搜索</span>{!loading && !error && <span>共 {total} 条</span>}</div>
        {error ? <p role="alert" className="px-4 py-5 text-sm text-red-600">{error}</p>
          : loading && !results.length ? <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-slate-400"><LoaderCircle className="size-4 animate-spin" />正在搜索…</div>
            : results.length ? <div className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5">{results.map((result) => <button key={result.doc_id} onClick={() => openDocument(result.doc_id)} className="flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition hover:bg-slate-50">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><FileSearch className="size-4" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800">{result.doc_title || result.doc_name}</span><span className="mt-1 block text-[11px] text-slate-400">{result.doc_type || "文件"}{result.hit ? ` · ${result.hit.replace(/<[^>]*>/g, "")}` : ""}</span></span>
            </button>)}</div>
              : <div className="px-4 py-6 text-center text-sm text-slate-400">没有找到匹配的文件</div>}
        {!loading && !error && total > PAGE_SIZE && <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2"><span className="text-[11px] text-slate-400">第 {page} / {Math.ceil(total / PAGE_SIZE)} 页</span><div className="flex items-center gap-1"><button disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40" aria-label="上一页"><ChevronLeft className="size-4" /></button><button disabled={page >= Math.ceil(total / PAGE_SIZE)} onClick={() => setPage((current) => current + 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40" aria-label="下一页"><ChevronRight className="size-4" /></button></div></div>}
      </div>}
    </div>
  )
}
