/**
 * Prueba de humo ampliada: renderiza en servidor todos los paneles que no
 * dependen de WebGL ni de un contexto 2D de canvas.
 *
 * Sirve para localizar errores de ejecución que dejan la interfaz en blanco
 * antes de que la escena 3D llegue a montarse.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { SimulationProvider } from '@/hooks/useSimulation';
import { TopBar } from '@/components/TopBar';
import { ControlPanel } from '@/components/ControlPanel';
import { StatsPanel } from '@/components/StatsPanel';
import { EventLog } from '@/components/EventLog';
import { MachineInfo } from '@/components/MachineInfo';
import { FollowPanel } from '@/components/FollowPanel';
import { ShiftSummary } from '@/components/ShiftSummary';
import { TourOverlay } from '@/components/TourOverlay';
import { ScenarioPanel } from '@/components/ScenarioPanel';
import { ConfigPanel } from '@/components/ConfigPanel';

function renderUi(element: ReactElement): string {
  return renderToStaticMarkup(<SimulationProvider>{element}</SimulationProvider>);
}

describe('renderizado de todos los paneles', () => {
  it('la barra superior se renderiza', () => {
    const html = renderUi(<TopBar onOpenConfig={() => undefined} onOpenScenarios={() => undefined} />);
    expect(html).toContain('PlasticSim 3D');
    expect(html).toContain('Jornada');
  });

  it('el panel de control se renderiza completo', () => {
    const html = renderUi(<ControlPanel onOpenConfig={() => undefined} />);
    expect(html).toContain('Simular jornada completa');
    expect(html).toContain('Máquinas');
  });

  it('el panel de indicadores incluye eficiencia y logística', () => {
    const html = renderUi(<StatsPanel />);
    expect(html).toContain('Eficiencia de línea');
    expect(html).toContain('Empaquetado y despacho');
    expect(html).toContain('Operarios');
  });

  it('el registro de eventos se renderiza', () => {
    expect(renderUi(<EventLog />)).toContain('Registro de eventos');
  });

  it('los paneles condicionales no pintan nada si están inactivos', () => {
    expect(renderUi(<MachineInfo />)).not.toContain('machine-card');
    expect(renderUi(<FollowPanel />)).not.toContain('follow-panel');
    expect(renderUi(<ShiftSummary />)).not.toContain('summary-card');
    expect(renderUi(<TourOverlay />)).not.toContain('tour-card');
  });

  it('los diálogos de escenarios y parámetros se renderizan', () => {
    expect(renderUi(<ScenarioPanel onClose={() => undefined} />)).toContain('Escenarios');
    expect(renderUi(<ConfigPanel onClose={() => undefined} />)).toContain('Parámetros');
  });
});
