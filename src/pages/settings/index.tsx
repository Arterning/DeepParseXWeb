import { Moon, Sun } from "lucide-react"

import { useTheme } from "@/components/theme-provider"

const appearanceOptions = [
  { value: "light", label: "浅色", description: "使用明亮的界面", icon: Sun },
  { value: "dark", label: "深色", description: "使用深色背景，减少暗处的屏幕亮度", icon: Moon },
] as const

export function SettingsPage() {
  const { theme, setTheme } = useTheme()

  return (
    <div className="h-[calc(100svh-68px)] overflow-y-auto bg-background px-6 py-8 text-foreground sm:px-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight">设置</h1>
          <p className="mt-2 text-sm text-muted-foreground">自定义工作空间的使用体验。</p>
        </div>

        <section className="rounded-2xl border bg-card p-6 text-card-foreground shadow-sm">
          <div className="mb-5">
            <h2 className="text-base font-semibold">外观</h2>
            <p className="mt-1 text-sm text-muted-foreground">选择工作空间的显示主题。</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="外观主题">
            {appearanceOptions.map(({ value, label, description, icon: Icon }) => {
              const selected = theme === value
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(value)}
                  className={`flex min-h-28 items-start gap-4 rounded-xl border p-4 text-left transition ${selected ? "border-sky-500 bg-sky-50 ring-2 ring-sky-500/15 dark:bg-sky-950/30" : "hover:bg-muted/60"}`}
                >
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200" : "bg-muted text-muted-foreground"}`}>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm font-medium">
                      {label}
                      <span className={`size-4 rounded-full border ${selected ? "border-[5px] border-sky-600" : "border-slate-300 dark:border-slate-600"}`} />
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
