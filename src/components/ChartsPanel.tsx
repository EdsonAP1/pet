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
import { formatInt } from '../utils/format';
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

const baseOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(10, 18, 28, 0.95)',
      borderColor: 'rgba(56, 189, 248, 0.35)',
      borderWidth: 1,
      titleColor: '#dde9f6',
      bodyColor: '#8ea3ba',
      padding: 8,
      displayColors: true,
      boxPadding: 3,
    },
  },
  scales: {
    x: {
      grid: { color: CHART_COLORS.grid },
      ticks: { color: CHART_COLORS.text, maxRotation: 0, autoSkipPadding: 18 },
      border: { color: 'rgba(94, 140, 180, 0.18)' },
    },
    y: {
      grid: { color: CHART_COLORS.grid },
      ticks: { color: CHART_COLORS.text },
      border: { color: 'rgba(94, 140, 180, 0.18)' },
      beginAtZero: true,
    },
  },
};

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
            borderWidth: 2,
            yAxisID: 'y',
          },
          {
            type: 'bar' as const,
            label: 'Por minuto',
            data: series.map((point) => point.completed),
            backgroundColor: 'rgba(245, 158, 11, 0.55)',
            borderRadius: 3,
            maxBarThickness: 10,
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
      scales: {
        ...baseOptions.scales,
        y: { ...baseOptions.scales?.y, position: 'left', title: { display: true, text: 'Acumulado (u)' } },
        y1: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: CHART_COLORS.orange },
          beginAtZero: true,
          title: { display: true, text: 'Por minuto (u)' },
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
          data: [chartSnapshot.counts.approved, chartSnapshot.counts.rejected],
          backgroundColor: ['rgba(34, 197, 94, 0.85)', 'rgba(239, 68, 68, 0.85)'],
          borderColor: ['#22c55e', '#ef4444'],
          borderWidth: 1.5,
        },
      ],
    }),
    [chartSnapshot.counts.approved, chartSnapshot.counts.rejected],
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
          backgroundColor: ['rgba(34, 211, 238, 0.75)', 'rgba(56, 189, 248, 0.75)', 'rgba(245, 158, 11, 0.75)'],
          borderColor: ['#22d3ee', '#38bdf8', '#f59e0b'],
          borderWidth: 1.5,
          borderRadius: 4,
          maxBarThickness: 46,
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
          borderWidth: 2,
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
          borderWidth: 2,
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
      cutout: '64%',
      plugins: {
        legend: { position: 'bottom', labels: { color: '#8ea3ba', boxWidth: 10, boxHeight: 10 } },
        tooltip: {
          backgroundColor: 'rgba(10, 18, 28, 0.95)',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          borderWidth: 1,
        },
      },
    }),
    [],
  );

  const barOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: CHART_COLORS.text } },
        y: {
          beginAtZero: true,
          max: 100,
          grid: { color: CHART_COLORS.grid },
          ticks: { color: CHART_COLORS.text, callback: (value) => `${value}%` },
        },
      },
    }),
    [],
  );

  const renderChart = () => {
    switch (tab) {
      case 'calidad':
        return (
          <div className="chart-area" style={{ height: 186 }}>
            <Doughnut data={qualityData} options={doughnutOptions} />
          </div>
        );
      case 'maquinas':
        return (
          <div className="chart-area">
            <Bar data={machinesData} options={barOptions} />
          </div>
        );
      case 'colas':
        return (
          <div className="chart-area">
            <Line
              data={queueData}
              options={{
                ...baseOptions,
                scales: {
                  ...baseOptions.scales,
                  y: { ...baseOptions.scales?.y, title: { display: true, text: 'Unidades' } },
                },
              }}
            />
          </div>
        );
      case 'material':
        return (
          <div className="chart-area">
            <Line
              data={materialData}
              options={{
                ...baseOptions,
                scales: {
                  ...baseOptions.scales,
                  y: { ...baseOptions.scales?.y, title: { display: true, text: 'Consumo (kg)' } },
                },
              }}
            />
          </div>
        );
      case 'produccion':
      default:
        return (
          <div className="chart-area">
            <Line data={productionData} options={productionOptions} />
          </div>
        );
    }
  };

  return (
    <section className="panel" aria-label="Gráficas de producción">
      <div className="panel__header">
        <span className="panel__header-icon">
          <Icon name="chart" size={14} />
        </span>
        <span className="panel__title">Analítica</span>
        <div className="panel__badge">{formatInt(series.at(-1)?.cumulativeCompleted ?? 0)} u acumuladas</div>
      </div>
      <div className="panel__body">
        <div className="chart-tabs" role="tablist">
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

        {tab === 'produccion' && (
          <div className="chart-legend">
            <span className="legend-item">
              <i style={{ background: CHART_COLORS.cyan }} /> Producción acumulada
            </span>
            <span className="legend-item">
              <i style={{ background: CHART_COLORS.orange }} /> Producción por minuto
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
