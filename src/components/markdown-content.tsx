import { Children, isValidElement, type ReactNode } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import { EChartsOptionChart } from "@/components/echarts-option-chart"

interface CodeBlockProps {
  className?: string
  children?: ReactNode
}

function isChartOption(source: string) {
  try {
    const value: unknown = JSON.parse(source)
    return Boolean(value && typeof value === "object" && !Array.isArray(value) && Array.isArray((value as { series?: unknown }).series))
  } catch {
    return false
  }
}

function chartOptionFromCode(children: ReactNode) {
  const code = Children.toArray(children).find((child) => isValidElement<CodeBlockProps>(child))
  if (!isValidElement<CodeBlockProps>(code)) return null
  const language = code.props.className?.match(/language-([\w-]+)/)?.[1]?.toLowerCase()
  const source = String(code.props.children ?? "").trim()
  if (language === "echarts") return source ? source : null
  return language === "json" && isChartOption(source) ? source : null
}

const markdownComponents: Components = {
  pre({ children }) {
    const option = chartOptionFromCode(children)
    if (option) return <EChartsOptionChart source={option} />
    return <pre className="my-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-slate-100">{children}</pre>
  },
}

export function MarkdownContent({ content }: { content: string }) {
  const trimmed = content.trim()
  if (isChartOption(trimmed)) return <EChartsOptionChart source={trimmed} />
  return (
    <div className="break-words [&_a]:text-sky-700 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:my-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:my-3 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:mb-3 [&_table]:my-3 [&_table]:w-full [&_td]:border [&_td]:border-slate-200 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-1.5 [&_ul]:my-2">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{content}</ReactMarkdown>
    </div>
  )
}
