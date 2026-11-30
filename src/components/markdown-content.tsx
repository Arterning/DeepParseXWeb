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

// Some model responses contain an ECharts option as plain JSON in the middle
// of an otherwise normal answer, instead of wrapping it in an `echarts` fence.
// Turn only complete JSON objects with a `series` array into chart fences.
function promoteInlineChartOptions(content: string) {
  let output = ""
  let cursor = 0
  let fence = false

  while (cursor < content.length) {
    const lineEnd = content.indexOf("\n", cursor)
    const end = lineEnd === -1 ? content.length : lineEnd
    const line = content.slice(cursor, end)
    if (/^\s*```/.test(line)) {
      fence = !fence
      output += line + (lineEnd === -1 ? "" : "\n")
      cursor = lineEnd === -1 ? content.length : lineEnd + 1
      continue
    }

    if (!fence && line.includes("{")) {
      let searchFrom = cursor
      let replaced = false
      while (searchFrom < end) {
        const start = content.indexOf("{", searchFrom)
        if (start === -1 || start >= end) break
        let depth = 0
        let inString = false
        let escaped = false
        let finish = -1
        for (let index = start; index < content.length; index += 1) {
          const char = content[index]
          if (inString) {
            if (escaped) escaped = false
            else if (char === "\\") escaped = true
            else if (char === '"') inString = false
            continue
          }
          if (char === '"') inString = true
          else if (char === "{") depth += 1
          else if (char === "}" && --depth === 0) { finish = index + 1; break }
        }
        if (finish !== -1 && isChartOption(content.slice(start, finish))) {
          output += content.slice(cursor, start) + `\n\n\`\`\`echarts\n${content.slice(start, finish)}\n\`\`\`\n`
          cursor = finish
          replaced = true
          break
        }
        searchFrom = start + 1
      }
      if (replaced) continue
    }

    output += content.slice(cursor, lineEnd === -1 ? content.length : lineEnd + 1)
    cursor = lineEnd === -1 ? content.length : lineEnd + 1
  }
  return output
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
  const markdown = promoteInlineChartOptions(content)
  return (
    <div className="break-words [&_a]:text-sky-700 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:my-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:my-3 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:mb-3 [&_table]:my-3 [&_table]:w-full [&_td]:border [&_td]:border-slate-200 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-1.5 [&_ul]:my-2">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{markdown}</ReactMarkdown>
    </div>
  )
}
