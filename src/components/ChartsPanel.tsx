/**
 * Panel inferior de gráficas dinámicas.
 *
 * Usa `chartSnapshot`, que se actualiza una vez por segundo: suficiente para
 * ver la evolución y mucho más barato que redibujar a 60 FPS.
 */
import { useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type { ChartData, ChartOptions } from 'chart.js';
import { useSimulation } from '../hooks/useSimulation';
import { MACHINES, MACHINE_ORDER } from '../simulation/machines/definitions';
import { formatDecimal, formatInt } from '../utils/format';
import { CHART_COLORS } from '../dashboard/chartSetup';
import { Icon } from './Icon';

type ChartTab = 'produccion' | 'calidad' | 'maquinas' | 'colas' | 'material';

const TABS: Array<{ id: ChartTab; label: string }> = [
  { id: 'produccion', label: 'Producción' },
  { id: 'calidad', label: 'Calidad' },
  { id: 'maquinas', label: 'Maquinaria' },
  { id: 'colas', label: 'Colas' },
  { id: 'material', label: 'Materia prima' },
];

/** Estilo común de los cuadros de información de las gráficas. */
const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(8, 15, 24, 0.96)',
  borderColor: 'rgba(56, 189, 248, 0.4)',
  borderWidth: 1,
  titleColor: '#eaf4ff',
  bodyColor: '#b9cade',
  padding: 10,
  cornerRadius: 8,
  displayColors: true,
  boxPadding: 4,
} as const;

const AXIS_BORDER = { color: 'rgba(94, 140, 180, 0.2)' } as const;

const baseOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: TOOLTIP_STYLE,
  },
  scales: {
    x: {
      grid: { color: CHART_COLORS.grid },
      ticks: { color: CHART_COLORS.text, maxRotation: 0, autoSkipPadding: 18, maxTicksLimit: 8 },
      border: AXIS_BORDER,
    },
    y: {
      grid: { color: CHART_COLORS.grid },
      ticks: { color: CHART_COLORS.text, padding: 6 },
      border: AXIS_BORDER,
      beginAtZero: true,
    },
  },
};

function axisTitle(text: string, color: string = CHART_COLORS.textStrong) {
  return {
    display: true,
    text,
    color,
    font: { size: 10, weight: 600 as const },
    padding: { top: 6, bottom: 2 },
  };
}

function minuteLabel(minute: number): string {
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

export function ChartsPanel() {
  const { chartSnapshot } = useSimulation();
  const [tab, setTab] = useState<ChartTab>('produccion');

  const series = chartSnapshot.series;
  const labels = useMemo(() => series.map((point) => minuteLabel(point.minute)), [series]);
  const lastPoint = series.at(-1);
  const approvedCount = chartSnapshot.counts.approved;
  const rejectedCount = chartSnapshot.counts.rejected;

  const productionData = useMemo(
    () =>
      ({
        labels,
        datasets: [
          {
            type: 'line' as const,
            label: 'Acumulado',
            data: series.map((point) => point.cumulativeCompleted),
            borderColor: CHART_COLORS.cyan,
            backgroundColor: 'rgba(34, 211, 238, 0.12)',
            fill: true,
            tension: 0.32,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: CHART_COLORS.cyan,
            pointHoverBorderColor: '#04121b',
            borderWidth: 2.5,
            yAxisID: 'y',
          },
          {
            type: 'bar' as const,
            label: 'Por minuto',
            data: series.map((point) => point.completed),
            backgroundColor: 'rgba(245, 158, 11, 0.65)',
            hoverBackgroundColor: 'rgba(251, 191, 36, 0.92)',
            borderRadius: 4,
            maxBarThickness: 12,
            yAxisID: 'y1',
          },
        ],
        // Gráfico mixto: Chart.js lo admite en tiempo de ejecución aunque el
        // tipo de `Line` solo contemple datasets de línea.
      }) as unknown as ChartData<'line', number[], string>,
    [labels, series],
  );

  const productionOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      ...baseOptions,
      plugins: {
        ...baseOptions.plugins,
        tooltip: {
          ...TOOLTIP_STYLE,
          callbacks: {
            title: (items) => `Minuto ${items[0]?.label ?? ''}`,
            label: (item) => {
              const value = formatInt(Number(item.raw));
              return item.dataset.label === 'Acumulado'
                ? ` Acumulado: ${value} envases`
                : ` Por minuto: ${value} envases/min`;
            },
          },
        },
      },
      scales: {
        ...baseOptions.scales,
        y: {
          ...baseOptions.scales?.y,
          position: 'left',
          title: axisTitle('Acumulado (u)', CHART_COLORS.cyan),
          ticks: { ...baseOptions.scales?.y?.ticks, color: CHART_COLORS.cyan },
          border: { ...AXIS_BORDER, color: 'rgba(34, 211, 238, 0.25)' },
        },
        y1: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: CHART_COLORS.orange, padding: 6 },
          border: { color: 'rgba(245, 158, 11, 0.25)' },
          beginAtZero: true,
          title: axisTitle('u/min', CHART_COLORS.orange),
        },
      },
    }),
    [],
  );

  const qualityData = useMemo(
    () => ({
      labels: ['Aprobados', 'Rechazados'],
      datasets: [
        {
          data: [approvedCount, rejectedCount],
          backgroundColor: ['rgba(34, 197, 94, 0.82)', 'rgba(239, 68, 68, 0.82)'],
          hoverBackgroundColor: ['#22c55e', '#ef4444'],
          borderColor: ['#86efac', '#fca5a5'],
          borderWidth: 1.5,
          spacing: 2,
          hoverOffset: 5,
        },
      ],
    }),
    [approvedCount, rejectedCount],
  );

  const machinesData = useMemo(
    () => ({
      labels: MACHINE_ORDER.map((id) => MACHINES[id].nombre),
      datasets: [
        {
          label: 'Utilización (%)',
          data: MACHINE_ORDER.map(
            (id) =>
              chartSnapshot.machines.find((machine) => machine.id === id)?.utilizationPct ?? 0,
          ),
          backgroundColor: [
            'rgba(34, 211, 238, 0.78)',
            'rgba(56, 189, 248, 0.78)',
            'rgba(245, 158, 11, 0.78)',
          ],
          hoverBackgroundColor: ['#22d3ee', '#38bdf8', '#f59e0b'],
          borderColor: ['#67e8f9', '#7dd3fc', '#fcd34d'],
          borderWidth: 1,
          borderRadius: 5,
          maxBarThickness: 26,
        },
      ],
    }),
    [chartSnapshot.machines],
  );

  const queueData = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: 'Ocupación máxima de la cola',
          data: series.map((point) => point.queueOccupancy),
          borderColor: CHART_COLORS.purple,
          backgroundColor: 'rgba(168, 85, 247, 0.12)',
          fill: true,
          tension: 0.25,
          pointRadius: 0,
          pointHoverRadius: 4,
          borderWidth: 2.5,
        },
      ],
    }),
    [labels, series],
  );

  const materialData = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: 'Consumo acumulado',
          data: series.map((point) => point.cumulativeConsumedGrams / 1000),
          borderColor: CHART_COLORS.orange,
          backgroundColor: 'rgba(245, 158, 11, 0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 0,
          pointHoverRadius: 4,
          borderWidth: 2.5,
        },
      ],
    }),
    [labels, series],
  );

  const doughnutOptions = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      cutout: '70%',
      plugins: {
        legend: { display: false },
        tooltip: {
          ...TOOLTIP_STYLE,
          callbacks: {
            label: (context) => {
              const value = Number(context.raw);
              const total = approvedCount + rejectedCount;
              const pct = total > 0 ? (value / total) * 100 : 0;
              return ` ${context.label}: ${formatInt(value)} envases (${formatDecimal(pct)} %)`;
            },
          },
        },
      },
    }),
    [approvedCount, rejectedCount],
  );

  const barOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: {
          ...TOOLTIP_STYLE,
          callbacks: {
            label: (context) => ` Utilización: ${formatDecimal(Number(context.raw))} %`,
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          max: 100,
          grid: { color: CHART_COLORS.grid },
          ticks: { color: CHART_COLORS.text, callback: (value) => `${value} %` },
          border: AXIS_BORDER,
        },
        y: {
          grid: { display: false },
          ticks: { color: CHART_COLORS.textStrong, font: { size: 11, weight: 600 } },
          border: { display: false },
        },
      },
    }),
    [],
  );

  const queueOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      ...baseOptions,
      plugins: {
        ...baseOptions.plugins,
        tooltip: {
          ...TOOLTIP_STYLE,
          callbacks: {
            label: (item) => ` Ocupación de cola: ${formatInt(Number(item.raw))} unidades`,
          },
        },
      },
      scales: {
        ...baseOptions.scales,
        y: {
          ...baseOptions.scales?.y,
          title: axisTitle('Unidades en espera', CHART_COLORS.purple),
          ticks: { color: CHART_COLORS.text, padding: 6, precision: 0 },
        },
      },
    }),
    [],
  );

  const materialOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      ...baseOptions,
      plugins: {
        ...baseOptions.plugins,
        tooltip: {
          ...TOOLTIP_STYLE,
          callbacks: {
            label: (item) => ` Consumo acumulado: ${formatDecimal(Number(item.raw))} kg`,
          },
        },
      },
      scales: {
        ...baseOptions.scales,
        y: {
          ...baseOptions.scales?.y,
          title: axisTitle('Masa consumida (kg)', CHART_COLORS.orange),
        },
      },
    }),
    [],
  );

  const renderChart = () => {
    switch (tab) {
      case 'calidad':
        return (
          <div className="chart-area chart-area--doughnut" style={{ height: 150 }}>
            <Doughnut data={qualityData} options={doughnutOptions} />
            <div className="chart-center" aria-hidden="true">
              <span className="chart-center__value">{formatDecimal(chartSnapshot.qualityPct)}%</span>
              <span className="chart-center__label">Calidad</span>
            </div>
          </div>
        );
      case 'maquinas':
        return (
          <div className="chart-area" style={{ height: 150 }}>
            <Bar data={machinesData} options={barOptions} />
          </div>
        );
      case 'colas':
        return (
          <div className="chart-area" style={{ height: 150 }}>
            <Line data={queueData} options={queueOptions} />
          </div>
        );
      case 'material':
        return (
          <div className="chart-area" style={{ height: 150 }}>
            <Line data={materialData} options={materialOptions} />
          </div>
        );
      case 'produccion':
      default:
        return (
          <div className="chart-area" style={{ height: 150 }}>
            <Line data={productionData} options={productionOptions} />
          </div>
        );
    }
  };

  const legend = (() => {
    switch (tab) {
      case 'calidad':
        return (
          <>
            <span className="legend-item">
              <i style={{ background: CHART_COLORS.green }} /> Aprobados · {formatInt(approvedCount)} u
            </span>
            <span className="legend-item">
              <i style={{ background: CHART_COLORS.red }} /> Rechazados · {formatInt(rejectedCount)} u
            </span>
          </>
        );
      case 'maquinas':
        return (
          <span className="legend-item">
            <i style={{ background: CHART_COLORS.cyan }} /> Utilización de cada estación (% del tiempo)
          </span>
        );
      case 'colas':
        return (
          <span className="legend-item">
            <i style={{ background: CHART_COLORS.purple }} /> Ocupación máxima registrada ·{' '}
            {formatInt(lastPoint?.queueOccupancy ?? 0)} u
          </span>
        );
      case 'material':
        return (
          <span className="legend-item">
            <i style={{ background: CHART_COLORS.orange }} /> Consumo acumulado ·{' '}
            {formatDecimal((lastPoint?.cumulativeConsumedGrams ?? 0) / 1000)} kg
          </span>
        );
      case 'produccion':
      default:
        return (
          <>
            <span className="legend-item">
              <i style={{ background: CHART_COLORS.cyan }} /> Acumulado ·{' '}
              {formatInt(lastPoint?.cumulativeCompleted ?? 0)} u
            </span>
            <span className="legend-item">
              <i style={{ background: CHART_COLORS.orange }} /> Último minuto ·{' '}
              {formatInt(lastPoint?.completed ?? 0)} u/min
            </span>
          </>
        );
    }
  })();

  return (
    <section className="panel" aria-label="Gráficas de producción">
      <div className="panel__header">
        <span className="panel__header-icon">
          <Icon name="chart" size={14} />
        </span>
        <span className="panel__title">Analítica</span>
        <div className="panel__badge">
          {formatInt(lastPoint?.cumulativeCompleted ?? 0)} u acumuladas
        </div>
      </div>
      <div className="panel__body">
        <div className="chart-tabs" role="tablist" aria-label="Tipo de gráfica">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`chart-tab${tab === item.id ? ' chart-tab--active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {renderChart()}

        <div className="chart-legend">{legend}</div>
      </div>
    </section>
  );
}
