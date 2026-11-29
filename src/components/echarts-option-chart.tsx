import { useEffect, useRef, useState } from "react"
import * as echarts from "echarts/core"
import {
  BarChart,
  BoxplotChart,
  FunnelChart,
  GaugeChart,
  GraphChart,
  HeatmapChart,
  LineChart,
  MapChart,
  ParallelChart,
  PieChart,
  PictorialBarChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreeChart,
  TreemapChart,
} from "echarts/charts"
import { CanvasRenderer } from "echarts/renderers"
import {
  CalendarComponent,
  DataZoomComponent,
  DatasetComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  PolarComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components"
import type { EChartsOption } from "echarts"

echarts.use([
  CanvasRenderer,
  BarChart,
  BoxplotChart,
  FunnelChart,
  GaugeChart,
  GraphChart,
  HeatmapChart,
  LineChart,
  MapChart,
  ParallelChart,
  PieChart,
  PictorialBarChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreeChart,
  TreemapChart,
  CalendarComponent,
  DataZoomComponent,
  DatasetComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  PolarComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
  VisualMapComponent,
])

export function EChartsOptionChart({ source }: { source: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let option: EChartsOption
    try {
      const parsed: unknown = JSON.parse(source)
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("图表配置必须是 JSON 对象")
      }
      option = parsed as EChartsOption
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "图表配置无效")
      return
    }

    setError("")
    const chart = echarts.init(container)
    const chartOption = { ...option } as Record<string, unknown>
    const toolbox = chartOption.toolbox as { feature?: Record<string, unknown> } | undefined
    chartOption.toolbox = toolbox
      ? { ...toolbox, feature: { ...toolbox.feature, saveAsImage: toolbox.feature?.saveAsImage ?? {} } }
      : { feature: { saveAsImage: {} } }
    chart.setOption(chartOption as EChartsOption)
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(container)

    return () => {
      observer.disconnect()
      chart.dispose()
    }
  }, [source])

  return error
    ? <div role="status" className="my-3 flex h-24 items-center justify-center rounded-lg border border-dashed border-red-200 px-4 text-sm text-red-600">图表配置无法解析：{error}</div>
    : <div ref={containerRef} className="my-4 h-[360px] w-full min-w-0 rounded-lg bg-white" aria-label="AI 生成的图表" />
}
