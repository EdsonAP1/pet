/**
 * Composición de la aplicación.
 *
 * Distribución: barra superior, tres columnas (controles, vista 3D,
 * indicadores) y una franja inferior con gráficas y registro de eventos.
 */
import { useState } from 'react';
import { ChartsPanel } from './components/ChartsPanel';
import { ConfigPanel } from './components/ConfigPanel';
import { ControlPanel } from './components/ControlPanel';
import { EventLog } from './components/EventLog';
import { ScenarioPanel } from './components/ScenarioPanel';
import { ShiftSummary } from './components/ShiftSummary';
import { StatsPanel } from './components/StatsPanel';
import { TopBar } from './components/TopBar';
import { Viewport } from './components/Viewport';
import { SimulationProvider, useSimulation } from './hooks/useSimulation';

function AppLayout() {
  const { tourStep } = useSimulation();
  const [configOpen, setConfigOpen] = useState(false);
  const [scenariosOpen, setScenariosOpen] = useState(false);

  return (
    <>
      <TopBar
        onOpenConfig={() => setConfigOpen(true)}
        onOpenScenarios={() => setScenariosOpen(true)}
      />

      <div className={`workspace${tourStep > 0 ? ' workspace--cinema' : ''}`}>
        <ControlPanel onOpenConfig={() => setConfigOpen(true)} />
        <Viewport />
        <StatsPanel />
      </div>

      <div className={`bottom-deck${tourStep > 0 ? ' bottom-deck--hidden' : ''}`}>
        <ChartsPanel />
        <EventLog />
      </div>

      {configOpen && <ConfigPanel onClose={() => setConfigOpen(false)} />}
      {scenariosOpen && <ScenarioPanel onClose={() => setScenariosOpen(false)} />}
      <ShiftSummary />
    </>
  );
}

export function App() {
  return (
    <SimulationProvider>
      <AppLayout />
    </SimulationProvider>
  );
}
