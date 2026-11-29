import { MessageSquareText } from "lucide-react"

export function ChatPage() {
  return (
    <div className="flex min-h-[calc(100svh-68px)] flex-col items-center justify-center px-8 text-center">
      <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-800"><MessageSquareText className="size-6" /></div>
      <h1 className="text-2xl font-semibold tracking-tight">开始一段对话</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">对话页面即将开放。你可以先从左侧菜单返回首页。</p>
    </div>
  )
}
