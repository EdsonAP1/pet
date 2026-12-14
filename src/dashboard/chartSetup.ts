/**
 * Configuración global de Chart.js.
 *
 * Chart.js 4 es "tree-shakeable": además de los elementos hay que registrar
 * los CONTROLADORES de cada tipo de gráfico. Sin `LineController`,
 * `BarController` o `DoughnutController`, montar el componente lanza
 * «"line" is not a registered controller» y React deja la página en blanco.
 */
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

ChartJS.register(
  // Controladores
  LineController,
  BarController,
  DoughnutController,
  // Elementos
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  // Escalas y utilidades
  CategoryScale,
  LinearScale,
  Filler,
  Legend,
  Tooltip,
);

ChartJS.defaults.color = '#93a9c0';
ChartJS.defaults.font.family =
  "'Inter', 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
ChartJS.defaults.font.size = 10.5;
ChartJS.defaults.borderColor = 'rgba(94, 140, 180, 0.16)';

export const CHART_COLORS = {
  cyan: '#22d3ee',
  blue: '#38bdf8',
  green: '#22c55e',
  red: '#ef4444',
  orange: '#f59e0b',
  purple: '#a855f7',
  grid: 'rgba(94, 140, 180, 0.14)',
  text: '#93a9c0',
  textStrong: '#d7e4f2',
} as const;
