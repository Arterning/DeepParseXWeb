import { NavLink, Outlet } from "react-router-dom"
import { Command, Home, MessageSquareText } from "lucide-react"

const menu = [
  { to: "/", title: "首页", icon: Home, end: true },
  { to: "/chat", title: "对话", icon: MessageSquareText, end: false },
]

export function WorkspaceLayout() {
  return (
    <div className="flex min-h-svh bg-[#f8f9fb] text-slate-900">
      <aside className="flex w-[248px] shrink-0 flex-col border-r border-slate-200/80 bg-white px-4 py-5">
        <div className="flex items-center gap-3 px-2"><div className="flex size-9 items-center justify-center rounded-xl bg-[#163b62] text-white"><Command className="size-[18px]" /></div><div className="font-semibold tracking-tight">LDA <span className="font-normal text-slate-500">Workspace</span></div></div>
        <div className="mt-10 px-3 text-[11px] font-semibold tracking-[.13em] text-slate-400">工作空间</div>
        <nav className="mt-3 space-y-1" aria-label="主导航">{menu.map(({ to, title, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition ${isActive ? "bg-sky-50 font-medium text-sky-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}><Icon className="size-[17px]" />{title}</NavLink>)}</nav>
        <div className="mt-auto rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"><div className="text-sm font-medium">LDA Workspace</div><div className="mt-1 text-xs text-slate-500">知识探索与协作</div></div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/80 px-8"><div className="text-sm text-slate-500">工作空间 <span className="mx-2 text-slate-300">/</span><span className="font-medium text-slate-800">LDA</span></div><div className="flex size-8 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800">{(localStorage.getItem("lda-remembered-username") || "L").slice(0, 1).toUpperCase()}</div></header>
        <Outlet />
      </main>
    </div>
  )
}
