/**
 * Prueba de humo de la interfaz.
 *
 * Renderiza en servidor los paneles reales (sin Canvas ni Chart.js, que
 * necesitan WebGL y un contexto 2D) para detectar errores de composición,
 * props indefinidas o accesos inválidos al snapshot.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { SimulationProvider } from '@/hooks/useSimulation';
import { ControlPanel } from '@/components/ControlPanel';
import { StatsPanel } from '@/components/StatsPanel';
import { EventLog } from '@/components/EventLog';

function renderUi(element: ReactElement): string {
  return renderToStaticMarkup(<SimulationProvider>{element}</SimulationProvider>);
}

describe('interfaz', () => {
  it('el panel de control muestra las acciones principales', () => {
    const html = renderUi(<ControlPanel onOpenConfig={() => undefined} />);

    expect(html).toContain('Control');
    expect(html).toContain('Iniciar');
    expect(html).toContain('Pausar');
    expect(html).toContain('Continuar');
    expect(html).toContain('Reiniciar');
    expect(html).toContain('Avanzar un evento');
    expect(html).toContain('Simular jornada completa');
    expect(html).toContain('Extrusora');
    expect(html).toContain('Sopladora');
    expect(html).toContain('Estación de inspección');
    expect(html).toContain('×100');
  });

  it('el panel de indicadores arranca con valores coherentes', () => {
    const html = renderUi(<StatsPanel />);

    expect(html).toContain('Terminados');
    expect(html).toContain('Calidad');
    expect(html).toContain('Cuello de botella');
    expect(html).toContain('Capacidad teórica');
    expect(html).toContain('225,0'); // 3600 / 16 s = 225 envases/h
    expect(html).toContain('Utilización de maquinaria');
  });

  it('el registro de eventos parte del mensaje inicial del motor', () => {
    const html = renderUi(<EventLog />);
    expect(html).toContain('Registro de eventos');
    expect(html).toContain('Simulador preparado');
  });
});
