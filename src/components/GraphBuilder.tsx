import { useEffect, useRef, useCallback, useMemo } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import type { ChartData, Column, ZoomState, CustomPanel, PanelConfigWithSettings } from '../types/ptat.types';
import { CPU_COLORS, POWER_COLORS } from '../utils/columnDefinitions';

// Colors for dynamic panels
const DYNAMIC_PANEL_COLORS = [
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#14B8A6', // teal
  '#F59E0B', // amber
  '#6366F1', // indigo
  '#10B981', // emerald
];

interface GraphBuilderProps {
  data: ChartData | null;
  visibleColumns: Column[];
  smoothingEnabled: boolean;
  isLoading: boolean;
  onZoomChange?: (zoom: ZoomState) => void;
  externalZoom?: ZoomState;
  chartId?: string;
  compact?: boolean;  // For split view - uses smaller minHeight
  customPanels?: CustomPanel[];  // Dynamic panels for additional columns
  panelConfigs?: PanelConfigWithSettings[];  // Panel configuration with order and settings
}

export default function GraphBuilder({
  data,
  visibleColumns,
  smoothingEnabled,
  isLoading,
  onZoomChange,
  externalZoom,
  chartId: _chartId = 'main',
  compact = false,
  customPanels = [],
  panelConfigs = []
}: GraphBuilderProps) {
  // chartId is for debugging/identification purposes
  void _chartId;
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const chartInitialized = useRef(false);
  const isExternalZoomUpdate = useRef(false);

  // Get sorted panel order from panelConfigs
  const sortedPanelOrder = useMemo(() => {
    if (panelConfigs.length === 0) {
      // Default order if no configs provided
      return [1, 2, 3, 4, 5];
    }
    return [...panelConfigs]
      .sort((a, b) => a.settings.order - b.settings.order)
      .map(p => p.panelNumber);
  }, [panelConfigs]);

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
    const option = buildChartOption(data, smoothingEnabled, buildLegendSelected(visibleColumns), customPanels, sortedPanelOrder, panelConfigs);
    chartInstance.current.setOption(option, true);
    chartInitialized.current = true;
  }, [data, smoothingEnabled, customPanels, sortedPanelOrder, panelConfigs]); // Rebuild when customPanels or panel config changes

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
  legendSelected: any,
  customPanels: CustomPanel[] = [],
  panelOrder: number[] = [1, 2, 3, 4, 5],
  panelConfigs: PanelConfigWithSettings[] = []
): EChartsOption {
  // Create a map for quick panel settings lookup
  const panelSettingsMap = new Map(
    panelConfigs.map(p => [`panel${p.panelNumber}`, p.settings])
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const series: any[] = [];

  // Calculate panel count - 5 base panels plus custom panels
  const visibleCustomPanels = customPanels.filter(p => p.visible);
  const totalPanels = 5 + visibleCustomPanels.length;

  // Dynamic panel heights - reduce base panel heights when custom panels exist
  const baseHeights = visibleCustomPanels.length === 0
    ? [12, 12, 20, 20, 15]  // Original heights when no custom panels
    : [10, 10, 16, 16, 12]; // Reduced heights to make room
  const customPanelHeight = visibleCustomPanels.length > 0
    ? Math.min(12, Math.floor(30 / visibleCustomPanels.length))  // Share 30% among custom panels
    : 0;

  const panelHeights = [...baseHeights, ...visibleCustomPanels.map(() => customPanelHeight)];
  const panelGaps = Array(totalPanels).fill(3);
  panelGaps[0] = 5; // First gap
  panelGaps[totalPanels - 1] = 5; // Last gap

  // Calculate actual data time range for auto-scaling X-axis
  let minTime = Infinity;
  let maxTime = -Infinity;

  const updateTimeRange = (arr: Array<[number, number | string, string]>) => {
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

  // Calculate grid positions - consistent left margin for all panels
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const grids: any[] = [];
  let currentTop = 5;
  for (let i = 0; i < totalPanels; i++) {
    grids.push({
      left: 130,  // Consistent margin for all panels (accommodates IA Clip labels)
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
    { gridIndex: 4, type: 'value', show: false, min: minTime, max: maxTime }
  ];

  // Add X-axes for custom panels
  visibleCustomPanels.forEach((_, idx) => {
    const gridIdx = 5 + idx;
    const isLast = idx === visibleCustomPanels.length - 1;
    xAxes.push({
      gridIndex: gridIdx,
      type: 'value',
      show: isLast,  // Only show X-axis label on last panel
      name: isLast ? 'Relative Time (mS)' : undefined,
      nameLocation: 'center',
      nameGap: 25,
      min: minTime,
      max: maxTime
    });
  });

  // If no custom panels, show X-axis on the last base panel (grid index 4)
  if (visibleCustomPanels.length === 0) {
    const lastGridIndex = panelOrder.length - 1;
    xAxes[lastGridIndex] = {
      gridIndex: lastGridIndex,
      type: 'value',
      name: 'Relative Time (mS)',
      nameLocation: 'center',
      nameGap: 25,
      min: minTime,
      max: maxTime
    };
  }

  // Create mapping from panel number to grid index based on panelOrder
  const panelToGridIndex = new Map<number, number>();
  panelOrder.forEach((panelNum, gridIdx) => {
    panelToGridIndex.set(panelNum, gridIdx);
  });

  // Helper to get grid split line settings from panel settings
  const getGridSettings = (panelNum: number) => {
    const settings = panelSettingsMap.get(`panel${panelNum}`);
    return {
      splitLine: {
        show: settings?.showMajorGrid ?? false,
        lineStyle: { color: '#e5e7eb', type: 'solid' as const }
      },
      minorSplitLine: {
        show: settings?.showMinorGrid ?? false,
        lineStyle: { color: '#f3f4f6', type: 'dashed' as const }
      }
    };
  };

  // Helper to get Y-axis min/max from panel settings
  const getYAxisRange = (panelNum: number, defaultMin?: number, defaultMax?: number) => {
    const settings = panelSettingsMap.get(`panel${panelNum}`);
    return {
      min: settings?.yAxisMin ?? defaultMin,
      max: settings?.yAxisMax ?? defaultMax
    };
  };

  // Y-Axes for each panel - built dynamically based on panelOrder
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const yAxes: any[] = [];

  // Build Y-axis for each grid position based on panel order
  panelOrder.forEach((panelNum, gridIdx) => {
    const gridSettings = getGridSettings(panelNum);

    switch (panelNum) {
      case 1: // CPU Residency
        yAxes.push({
          gridIndex: gridIdx,
          name: 'CPU Residency',
          nameLocation: 'middle',
          nameGap: 45,
          ...getYAxisRange(1),
          ...gridSettings
        });
        break;
      case 2: // IA Clip
        yAxes.push({
          gridIndex: gridIdx,
          type: 'category',
          name: 'IA Clip',
          nameLocation: 'middle',
          nameGap: 120,
          data: data.iaClipCategories || ['Not Clipped'],
          axisLabel: {
            fontSize: 10,
            width: 110,
            overflow: 'truncate',
            interval: 0
          },
          ...gridSettings
        });
        break;
      case 3: // Temperature
        yAxes.push({
          gridIndex: gridIdx,
          name: 'Temp (°C)',
          nameLocation: 'middle',
          nameGap: 45,
          ...getYAxisRange(3, 20, 100),
          ...gridSettings
        });
        break;
      case 4: // Frequency
        yAxes.push({
          gridIndex: gridIdx,
          name: 'Freq (MHz)',
          nameLocation: 'middle',
          nameGap: 45,
          ...getYAxisRange(4, 2000, 5600),
          ...gridSettings
        });
        break;
      case 5: // Power
        yAxes.push({
          gridIndex: gridIdx,
          name: 'Power (W)',
          nameLocation: 'middle',
          nameGap: 45,
          ...getYAxisRange(5),
          ...gridSettings
        });
        break;
    }
  });

  // Add Y-axes for custom panels
  visibleCustomPanels.forEach((panel, idx) => {
    const gridIdx = 5 + idx;
    yAxes.push({
      gridIndex: gridIdx,
      name: panel.title,
      nameLocation: 'middle',
      nameGap: 45
    });
  });

  // Helper to get reference lines as ECharts markLine
  const getMarkLine = (panelNum: number) => {
    const settings = panelSettingsMap.get(`panel${panelNum}`);
    if (!settings?.referenceLines || settings.referenceLines.length === 0) {
      return undefined;
    }
    return {
      silent: true,
      symbol: 'none',
      data: settings.referenceLines.map(ref => ({
        yAxis: ref.value,
        label: {
          show: !!ref.label,
          formatter: ref.label || '',
          position: 'insideEndTop' as const
        },
        lineStyle: {
          color: ref.color,
          type: ref.lineStyle === 'solid' ? 'solid' as const : ref.lineStyle === 'dashed' ? 'dashed' as const : 'dotted' as const,
          width: 1.5
        }
      }))
    };
  };

  // Get axis index from panelToGridIndex map
  const getAxisIndex = (panelNum: number) => panelToGridIndex.get(panelNum) ?? (panelNum - 1);

  // Panel 1: CPU Residency - always add all series, visibility controlled via dispatchAction
  if (data.cpuResidency.length > 0) {
    const axisIdx = getAxisIndex(1);
    series.push({
      name: 'CPU Residency',
      type: 'line',
      xAxisIndex: axisIdx,
      yAxisIndex: axisIdx,
      data: data.cpuResidency.map(([x, y]) => [x, y]),
      smooth: smoothingEnabled,
      showSymbol: false,
      sampling: 'lttb', // Use LTTB sampling for large datasets
      large: true, // Enable large mode for better performance
      largeThreshold: 2000,
      lineStyle: { width: 1.5, color: '#5470c6' },
      itemStyle: { color: '#5470c6' },
      areaStyle: undefined,
      markLine: getMarkLine(1)
    });
  }

  // Panel 2: IA Clip Reason (Scatter)
  if (data.iaClip.length > 0) {
    const axisIdx = getAxisIndex(2);
    series.push({
      name: 'IA Clip Reason',
      type: 'scatter',
      xAxisIndex: axisIdx,
      yAxisIndex: axisIdx,
      data: data.iaClip.map(([x, y]) => [x, y]),
      symbolSize: 3,
      large: true,
      largeThreshold: 2000,
      itemStyle: { color: '#ee6666' }
      // Note: markLine doesn't make sense for categorical axis
    });
  }

  // Panel 3: CPU Temperature (24 lines)
  const tempAxisIdx = getAxisIndex(3);
  const tempMarkLine = getMarkLine(3);
  for (let i = 0; i < 24; i++) {
    if (data.temperatures[i] && data.temperatures[i].length > 0) {
      series.push({
        name: `CPU${i} Temp`,
        type: 'line',
        xAxisIndex: tempAxisIdx,
        yAxisIndex: tempAxisIdx,
        data: data.temperatures[i].map(([x, y]) => [x, y]),
        smooth: smoothingEnabled,
        showSymbol: false,
        sampling: 'lttb',
        large: true,
        largeThreshold: 2000,
        lineStyle: { width: 1, color: CPU_COLORS[i] },
        itemStyle: { color: CPU_COLORS[i] },
        areaStyle: undefined,
        // Only add markLine to first series to avoid duplicates
        markLine: i === 0 ? tempMarkLine : undefined
      });
    }
  }

  // Panel 4: CPU Frequency (24 lines)
  const freqAxisIdx = getAxisIndex(4);
  const freqMarkLine = getMarkLine(4);
  for (let i = 0; i < 24; i++) {
    if (data.frequencies[i] && data.frequencies[i].length > 0) {
      series.push({
        name: `CPU${i} Freq`,
        type: 'line',
        xAxisIndex: freqAxisIdx,
        yAxisIndex: freqAxisIdx,
        data: data.frequencies[i].map(([x, y]) => [x, y]),
        smooth: smoothingEnabled,
        showSymbol: false,
        sampling: 'lttb',
        large: true,
        largeThreshold: 2000,
        lineStyle: { width: 1, color: CPU_COLORS[i] },
        itemStyle: { color: CPU_COLORS[i] },
        areaStyle: undefined,
        // Only add markLine to first series to avoid duplicates
        markLine: i === 0 ? freqMarkLine : undefined
      });
    }
  }

  // Panel 5: Power
  const powerAxisIdx = getAxisIndex(5);
  const powerMarkLine = getMarkLine(5);
  if (data.powerIA.length > 0) {
    series.push({
      name: 'IA Power',
      type: 'line',
      xAxisIndex: powerAxisIdx,
      yAxisIndex: powerAxisIdx,
      data: data.powerIA.map(([x, y]) => [x, y]),
      smooth: smoothingEnabled,
      showSymbol: false,
      sampling: 'lttb',
      large: true,
      largeThreshold: 2000,
      lineStyle: { width: 1.5, color: POWER_COLORS.ia },
      itemStyle: { color: POWER_COLORS.ia },
      areaStyle: undefined,
      markLine: powerMarkLine
    });
  }
  if (data.powerPackage.length > 0) {
    series.push({
      name: 'Package Power',
      type: 'line',
      xAxisIndex: powerAxisIdx,
      yAxisIndex: powerAxisIdx,
      data: data.powerPackage.map(([x, y]) => [x, y]),
      smooth: smoothingEnabled,
      showSymbol: false,
      sampling: 'lttb',
      large: true,
      largeThreshold: 2000,
      lineStyle: { width: 1.5, color: POWER_COLORS.package },
      itemStyle: { color: POWER_COLORS.package },
      areaStyle: undefined
      // Don't duplicate markLine for Package Power
    });
  }

  // Custom panels (dynamic columns)
  visibleCustomPanels.forEach((panel, idx) => {
    const axisIdx = 5 + idx;
    const colData = data.dynamicColumns[panel.columnName];
    if (colData && colData.length > 0) {
      const color = DYNAMIC_PANEL_COLORS[idx % DYNAMIC_PANEL_COLORS.length];
      series.push({
        name: panel.title,
        type: 'line',
        xAxisIndex: axisIdx,
        yAxisIndex: axisIdx,
        data: colData.map(([x, y]) => [x, y]),
        smooth: smoothingEnabled,
        showSymbol: false,
        sampling: 'lttb',
        large: true,
        largeThreshold: 2000,
        lineStyle: { width: 1.5, color },
        itemStyle: { color },
        areaStyle: undefined
      });
    }
  });

  // Build xAxisIndex array for dataZoom (includes all panels)
  const allXAxisIndices = Array.from({ length: totalPanels }, (_, i) => i);

  return {
    animation: false, // Disable animation for instant updates
    progressive: 500, // Progressive rendering for smooth loading
    progressiveThreshold: 3000, // Enable when more than 3000 points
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
      confine: true,
      renderMode: 'html', // HTML tooltip is faster than canvas
      appendToBody: true // Prevent clipping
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
        xAxisIndex: allXAxisIndices,
        start: 0,
        end: 100
      },
      {
        type: 'slider',
        xAxisIndex: allXAxisIndices,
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
