import { useEffect, useRef, useCallback } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import type { ChartData, Column, ZoomState } from '../types/ptat.types';
import { CPU_COLORS, POWER_COLORS } from '../utils/columnDefinitions';


interface GraphBuilderProps {
  data: ChartData | null;
  visibleColumns: Column[];
  smoothingEnabled: boolean;
  isLoading: boolean;
  onZoomChange?: (zoom: ZoomState) => void;
  externalZoom?: ZoomState;
  chartId?: string;
  compact?: boolean;  // For split view - uses smaller minHeight
}

export default function GraphBuilder({
  data,
  visibleColumns,
  smoothingEnabled,
  isLoading,
  onZoomChange,
  externalZoom,
  chartId: _chartId = 'main',
  compact = false
}: GraphBuilderProps) {
  // chartId is for debugging/identification purposes
  void _chartId;
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const chartInitialized = useRef(false);
  const isExternalZoomUpdate = useRef(false);

  // Initialize chart instance
  useEffect(() => {
    if (!chartRef.current) return;

    chartInstance.current = echarts.init(chartRef.current, null, {
      renderer: 'canvas',
      useDirtyRect: true
    });

    // Handle resize
    const handleResize = () => {
      chartInstance.current?.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chartInstance.current?.dispose();
      chartInitialized.current = false;
    };
  }, []);

  // Build legend selected state from visibleColumns
  const buildLegendSelected = useCallback((cols: Column[]) => {
    const visible = new Set(cols.filter(c => c.visible).map(c => c.id));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const selected: any = {};

    selected['CPU Residency'] = visible.has('cpu_residency');
    selected['IA Clip Reason'] = visible.has('ia_clip');
    for (let i = 0; i < 24; i++) {
      selected[`CPU${i} Temp`] = visible.has(`cpu${i}_temp`);
      selected[`CPU${i} Freq`] = visible.has(`cpu${i}_freq`);
    }
    selected['IA Power'] = visible.has('power_ia');
    selected['Package Power'] = visible.has('power_package');

    return selected;
  }, []);

  // Effect 1: Build chart when DATA changes (full rebuild)
  useEffect(() => {
    if (!chartInstance.current || !data) return;

    // Build chart with initial legend selection
    const option = buildChartOption(data, smoothingEnabled, buildLegendSelected(visibleColumns));
    chartInstance.current.setOption(option, true);
    chartInitialized.current = true;
  }, [data, smoothingEnabled]); // NOT visibleColumns - handled separately

  // Effect 2: Toggle visibility when COLUMNS change - single setOption call
  useEffect(() => {
    if (!chartInstance.current || !data || !chartInitialized.current) return;

    // Single setOption call with just legend.selected - much faster than dispatchAction
    chartInstance.current.setOption({
      legend: {
        selected: buildLegendSelected(visibleColumns)
      }
    }, false); // false = merge, don't replace
  }, [visibleColumns, data, buildLegendSelected]);

  // Effect 3: Set up zoom event listener for sync
  useEffect(() => {
    if (!chartInstance.current || !onZoomChange) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handleZoom = (params: any) => {
      // Don't emit if this was triggered by external zoom
      if (isExternalZoomUpdate.current) {
        isExternalZoomUpdate.current = false;
        return;
      }

      let start = 0;
      let end = 100;

      if (params.batch && params.batch.length > 0) {
        start = params.batch[0].start;
        end = params.batch[0].end;
      } else if (params.start !== undefined && params.end !== undefined) {
        start = params.start;
        end = params.end;
      }

      onZoomChange({ start, end });
    };

    chartInstance.current.on('dataZoom', handleZoom);

    return () => {
      chartInstance.current?.off('dataZoom', handleZoom);
    };
  }, [onZoomChange]);

  // Effect 4: Apply external zoom state
  useEffect(() => {
    if (!chartInstance.current || !externalZoom || !chartInitialized.current) return;

    isExternalZoomUpdate.current = true;
    chartInstance.current.dispatchAction({
      type: 'dataZoom',
      start: externalZoom.start,
      end: externalZoom.end
    });
  }, [externalZoom]);

  return (
    <div className="w-full h-full relative" style={compact ? undefined : { minHeight: '875px' }}>
      {/* Chart container - always rendered */}
      <div
        ref={chartRef}
        className="w-full h-full absolute inset-0"
        style={{ visibility: data ? 'visible' : 'hidden' }}
      />

      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50">
          <div className="text-center">
            <div className="animate-spin inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full mb-4" />
            <p className="text-gray-600">Processing data...</p>
          </div>
        </div>
      )}

      {/* No data message */}
      {!data && !isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50">
          <p className="text-gray-500 text-lg">
            Select files to view graphs
          </p>
        </div>
      )}
    </div>
  );
}

function buildChartOption(
  data: ChartData,
  smoothingEnabled: boolean,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  legendSelected: any
): EChartsOption {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const series: any[] = [];
  const panelHeights = [12, 8, 20, 20, 15]; // Percentage heights for 5 panels
  const panelGaps = [5, 3, 3, 3, 5]; // Gaps between panels

  // Calculate actual data time range for auto-scaling X-axis
  let minTime = Infinity;
  let maxTime = -Infinity;

  const updateTimeRange = (arr: Array<[number, number, string]>) => {
    for (const [t] of arr) {
      if (t < minTime) minTime = t;
      if (t > maxTime) maxTime = t;
    }
  };

  if (data.cpuResidency.length > 0) updateTimeRange(data.cpuResidency);
  if (data.iaClip.length > 0) updateTimeRange(data.iaClip);
  for (const temps of data.temperatures) {
    if (temps.length > 0) updateTimeRange(temps);
  }
  for (const freqs of data.frequencies) {
    if (freqs.length > 0) updateTimeRange(freqs);
  }
  if (data.powerIA.length > 0) updateTimeRange(data.powerIA);
  if (data.powerPackage.length > 0) updateTimeRange(data.powerPackage);

  // Default range if no data
  if (minTime === Infinity) minTime = 0;
  if (maxTime === -Infinity) maxTime = 1000;

  // Calculate grid positions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const grids: any[] = [];
  let currentTop = 5;
  for (let i = 0; i < 5; i++) {
    grids.push({
      left: 70,
      right: 30,
      top: `${currentTop}%`,
      height: `${panelHeights[i]}%`
    });
    currentTop += panelHeights[i] + panelGaps[i];
  }

  // X-Axes for each panel - with auto-scaled min/max
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const xAxes: any[] = [
    { gridIndex: 0, type: 'value', show: false, min: minTime, max: maxTime },
    { gridIndex: 1, type: 'value', show: false, min: minTime, max: maxTime },
    { gridIndex: 2, type: 'value', show: false, min: minTime, max: maxTime },
    { gridIndex: 3, type: 'value', show: false, min: minTime, max: maxTime },
    {
      gridIndex: 4,
      type: 'value',
      name: 'Relative Time (mS)',
      nameLocation: 'center',
      nameGap: 25,
      min: minTime,
      max: maxTime
    }
  ];

  // Y-Axes for each panel
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const yAxes: any[] = [
    { gridIndex: 0, name: 'CPU Residency', nameLocation: 'middle', nameGap: 45 },
    { gridIndex: 1, name: 'IA Clip', nameLocation: 'middle', nameGap: 45 },
    {
      gridIndex: 2,
      name: 'Temp (°C)',
      nameLocation: 'middle',
      nameGap: 45,
      min: 20,
      max: 100
    },
    {
      gridIndex: 3,
      name: 'Freq (MHz)',
      nameLocation: 'middle',
      nameGap: 45,
      min: 2000,
      max: 5600
    },
    { gridIndex: 4, name: 'Power (W)', nameLocation: 'middle', nameGap: 45 }
  ];

  // Panel 1: CPU Residency - always add all series, visibility controlled via dispatchAction
  if (data.cpuResidency.length > 0) {
    series.push({
      name: 'CPU Residency',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: data.cpuResidency.map(([x, y]) => [x, y]),
      smooth: smoothingEnabled,
      showSymbol: false,
      lineStyle: { width: 1.5, color: '#5470c6' },
      itemStyle: { color: '#5470c6' },
      areaStyle: undefined
    });
  }

  // Panel 2: IA Clip Reason (Scatter)
  if (data.iaClip.length > 0) {
    series.push({
      name: 'IA Clip Reason',
      type: 'scatter',
      xAxisIndex: 1,
      yAxisIndex: 1,
      data: data.iaClip.map(([x, y]) => [x, y]),
      symbolSize: 3,
      itemStyle: { color: '#ee6666' }
    });
  }

  // Panel 3: CPU Temperature (24 lines)
  for (let i = 0; i < 24; i++) {
    if (data.temperatures[i] && data.temperatures[i].length > 0) {
      series.push({
        name: `CPU${i} Temp`,
        type: 'line',
        xAxisIndex: 2,
        yAxisIndex: 2,
        data: data.temperatures[i].map(([x, y]) => [x, y]),
        smooth: smoothingEnabled,
        showSymbol: false,
        lineStyle: { width: 1, color: CPU_COLORS[i] },
        itemStyle: { color: CPU_COLORS[i] },
        areaStyle: undefined
      });
    }
  }

  // Panel 4: CPU Frequency (24 lines)
  for (let i = 0; i < 24; i++) {
    if (data.frequencies[i] && data.frequencies[i].length > 0) {
      series.push({
        name: `CPU${i} Freq`,
        type: 'line',
        xAxisIndex: 3,
        yAxisIndex: 3,
        data: data.frequencies[i].map(([x, y]) => [x, y]),
        smooth: smoothingEnabled,
        showSymbol: false,
        lineStyle: { width: 1, color: CPU_COLORS[i] },
        itemStyle: { color: CPU_COLORS[i] },
        areaStyle: undefined
      });
    }
  }

  // Panel 5: Power
  if (data.powerIA.length > 0) {
    series.push({
      name: 'IA Power',
      type: 'line',
      xAxisIndex: 4,
      yAxisIndex: 4,
      data: data.powerIA.map(([x, y]) => [x, y]),
      smooth: smoothingEnabled,
      showSymbol: false,
      lineStyle: { width: 1.5, color: POWER_COLORS.ia },
      itemStyle: { color: POWER_COLORS.ia },
      areaStyle: undefined
    });
  }
  if (data.powerPackage.length > 0) {
    series.push({
      name: 'Package Power',
      type: 'line',
      xAxisIndex: 4,
      yAxisIndex: 4,
      data: data.powerPackage.map(([x, y]) => [x, y]),
      smooth: smoothingEnabled,
      showSymbol: false,
      lineStyle: { width: 1.5, color: POWER_COLORS.package },
      itemStyle: { color: POWER_COLORS.package },
      areaStyle: undefined
    });
  }

  return {
    animation: false, // Disable animation for instant updates
    legend: {
      show: false, // Hidden legend - visibility controlled via legend.selected
      selected: legendSelected
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'cross',
        link: [{ xAxisIndex: 'all' }]
      },
      confine: true
    },
    toolbox: {
      right: 10,
      feature: {
        dataZoom: { yAxisIndex: false },
        restore: {},
        saveAsImage: { pixelRatio: 2 }
      }
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: [0, 1, 2, 3, 4],
        start: 0,
        end: 100
      },
      {
        type: 'slider',
        xAxisIndex: [0, 1, 2, 3, 4],
        bottom: 10,
        height: 24,
        start: 0,
        end: 100,
        backgroundColor: '#fff7ed',
        borderColor: '#fdba74',
        fillerColor: 'rgba(251, 146, 60, 0.25)',
        handleStyle: {
          color: '#f97316',
          borderColor: '#ea580c'
        },
        moveHandleStyle: {
          color: '#fdba74'
        },
        emphasis: {
          handleStyle: {
            color: '#ea580c',
            borderColor: '#c2410c'
          }
        },
        dataBackground: {
          lineStyle: { color: '#111827' },
          areaStyle: { color: '#9ca3af' }
        },
        selectedDataBackground: {
          lineStyle: { color: '#000000' },
          areaStyle: { color: '#4b5563' }
        }
      }
    ] as any,
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    series
  };
}
