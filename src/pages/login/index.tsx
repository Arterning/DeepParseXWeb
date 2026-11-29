import { useState, type FormEvent } from "react"
import { useLocation, useNavigate, type Location } from "react-router-dom"
import {
  ArrowRight,
  AtSign,
  Check,
  Command,
  LockKeyhole,
  Sparkles,
} from "lucide-react"

import { login } from "@/api/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { REMEMBERED_USERNAME_KEY, TOKEN_KEY } from "@/lib/auth"

interface LoginLocationState {
  from?: Location
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as LoginLocationState | null)?.from
  const [username, setUsername] = useState(
    () => localStorage.getItem(REMEMBERED_USERNAME_KEY) ?? "",
  )
  const [password, setPassword] = useState("")
  const [remember, setRemember] = useState(
    Boolean(localStorage.getItem(REMEMBERED_USERNAME_KEY)),
  )
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (loading) return
    setError("")
    setLoading(true)
    try {
      const token = await login(username, password)
      localStorage.setItem(TOKEN_KEY, token)
      if (remember) localStorage.setItem(REMEMBERED_USERNAME_KEY, username)
      else localStorage.removeItem(REMEMBERED_USERNAME_KEY)
      navigate(from?.pathname ?? "/", { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法连接登录服务，请稍后重试。")
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="relative grid min-h-svh overflow-hidden bg-[#f7f8fa] lg:grid-cols-[1.08fr_.92fr]">
      <div className="pointer-events-none absolute -top-48 -left-40 size-[34rem] rounded-full bg-sky-200/30 blur-3xl" />
      <section className="relative hidden min-h-svh flex-col justify-between overflow-hidden bg-[#101d32] px-12 py-10 text-white lg:flex xl:px-20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_20%,rgba(52,129,204,.32),transparent_48%),radial-gradient(ellipse_at_90%_85%,rgba(22,72,115,.5),transparent_45%)]" />
        <div className="absolute inset-0 opacity-[.16] [background-image:linear-gradient(rgba(255,255,255,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
        <div className="relative flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15"><Command className="size-5" /></div>
          <span className="text-lg font-semibold tracking-tight">LDA <span className="font-normal text-slate-300">Workspace</span></span>
        </div>
        <div className="relative max-w-xl pb-10">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-sky-200/20 bg-sky-300/10 px-3 py-1.5 text-xs text-sky-100"><Sparkles className="size-3.5" />让知识工作更进一步</div>
          <h1 className="text-4xl leading-[1.2] font-medium tracking-tight xl:text-5xl">把知识连接起来，<br /><span className="text-sky-300">让想法开始生长。</span></h1>
          <p className="mt-6 max-w-md text-base leading-7 text-slate-300">在一个安静、专注的工作空间里，探索信息、整理思路，并与 AI 一起发现新的可能。</p>
          <div className="mt-12 flex items-center gap-3 text-sm text-slate-300"><div className="flex -space-x-2">{["bg-sky-300", "bg-indigo-300", "bg-teal-300"].map((color) => <span key={color} className={`size-8 rounded-full border-2 border-[#101d32] ${color}`} />)}</div><span>为团队的知识探索而设计</span></div>
        </div>
        <div className="relative flex items-center justify-between text-xs text-slate-400"><span>© 2026 LDA Workspace</span><span>安全 · 专注 · 高效</span></div>
      </section>

      <section className="relative flex min-h-svh items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[390px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden"><div className="flex size-10 items-center justify-center rounded-xl bg-[#13233a] text-white"><Command className="size-5" /></div><span className="text-lg font-semibold tracking-tight">LDA Workspace</span></div>
          <div className="mb-8">
            <p className="mb-3 text-sm font-medium tracking-wide text-sky-700">欢迎回来</p>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">登录你的工作空间</h2>
            <p className="mt-2 text-sm text-slate-500">输入账号信息，继续你的知识探索。</p>
          </div>
          <form className="space-y-5" onSubmit={submit}>
            <label className="block space-y-2 text-sm font-medium text-slate-700" htmlFor="username">用户名
              <span className="relative block"><AtSign className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-slate-400" /><Input id="username" autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="请输入用户名" className="pl-10 pr-4 font-normal" /></span>
            </label>
            <label className="block space-y-2 text-sm font-medium text-slate-700" htmlFor="password">密码
              <span className="relative block"><LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-slate-400" /><Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="请输入密码" className="pl-10 pr-4 font-normal" /></span>
            </label>
            <div className="flex items-center justify-between pt-0.5">
              <button type="button" onClick={() => setRemember(!remember)} className="flex items-center gap-2 text-sm text-slate-600"><span className={`flex size-4 items-center justify-center rounded border transition ${remember ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white"}`}>{remember && <Check className="size-3" />}</span>记住用户名</button>
              <span className="text-xs text-slate-400">忘记密码请联系管理员</span>
            </div>
            {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm leading-5 text-red-700">{error}</p>}
            <Button type="submit" disabled={loading} className="h-12 w-full rounded-xl bg-[#163b62] text-[15px] text-white shadow-lg shadow-sky-950/10 hover:bg-[#204e79]">{loading ? "正在登录…" : <>登录 <ArrowRight className="ml-1 size-4" /></>}</Button>
          </form>
          <p className="mt-8 text-center text-xs text-slate-400">登录即表示你同意遵守组织的使用规范</p>
        </div>
      </section>
    </main>
  )
}
