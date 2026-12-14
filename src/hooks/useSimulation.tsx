/**
 * Controlador de la simulación para React.
 *
 * Mantiene una única instancia del motor, hace avanzar el reloj virtual con
 * requestAnimationFrame, y publica snapshots a la interfaz con dos ritmos:
 *  - 10 Hz para los indicadores numéricos.
 *  - 1 Hz para las gráficas (evita re-renderizar Chart.js 60 veces por segundo).
 *
 * La escena 3D NO usa estos snapshots: lee el motor directamente en cada
 * fotograma para animar sin provocar re-renderes de React.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { SimulationEngine } from '../simulation/engine/SimulationEngine';
import { createDefaultParams } from '../simulation/engine/defaults';
import { isParamsValid, validateParams } from '../simulation/engine/validation';
import type { ValidationIssue } from '../simulation/engine/validation';
import type { MachineId, SimulationParams } from '../types/simulation';
import type { SimulationSnapshot } from '../types/snapshot';
import { SCENARIOS, compareScenarios, type ScenarioDefinition, type ScenarioId } from '../simulation/scenarios/scenarios';
import type { ScenarioResult } from '../simulation/scenarios/scenarios';

export type CameraView =
  | 'panoramica'
  | 'isometrica'
  | 'nave'
  | 'superior'
  | 'almacenes'
  | 'logistica'
  | 'barrio'
  | 'proceso1'
  | 'proceso2'
  | 'proceso3'
  | 'proceso4'
  | 'proceso5';

export interface SimulationContextValue {
  engine: SimulationEngine;
  snapshot: SimulationSnapshot;
  chartSnapshot: SimulationSnapshot;
  params: SimulationParams;
  issues: ValidationIssue[];
  speed: number;
  selectedMachine: MachineId | null;
  cameraView: CameraView;
  tourStep: number;
  isFullscreen: boolean;
  scenarioResults: ScenarioResult[];
  scenarioDefinitions: ScenarioDefinition[];
  activeScenario: ScenarioId | null;
  updateScenario: (id: ScenarioId, field: keyof SimulationParams, value: number) => void;
  copyCurrentToScenario: (id: ScenarioId) => void;
  updateScenarioCommon: (field: 'shiftHours' | 'seed', value: number) => void;
  runningScenario: ScenarioId | null;
  followedUnitId: number | null;
  followUnit: (id: number | null) => void;
  followLatest: () => void;
  summaryOpen: boolean;
  openSummary: () => void;
  closeSummary: () => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  step: () => void;
  runFullShift: () => void;
  setSpeed: (speed: number) => void;
  stopMachine: (id: MachineId) => void;
  resumeMachine: (id: MachineId) => void;
  selectMachine: (id: MachineId | null) => void;
  setCameraView: (view: CameraView) => void;
  setTourStep: (step: number) => void;
  toggleFullscreen: () => void;
  applyParams: (params: SimulationParams) => boolean;
  restoreDefaults: () => void;
  loadScenario: (id: ScenarioId) => void;
  runAllScenarios: () => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({ children }: { children: ReactNode }) {
  const [params, setParams] = useState<SimulationParams>(() => createDefaultParams());
  const engineRef = useRef<SimulationEngine | null>(null);
  if (engineRef.current === null) {
    engineRef.current = new SimulationEngine(params);
  }
  const engine = engineRef.current;

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => engine.getSnapshot());
  const [chartSnapshot, setChartSnapshot] = useState<SimulationSnapshot>(() => engine.getSnapshot());
  const [speed, setSpeedState] = useState<number>(params.speedMultiplier);
  const [selectedMachine, setSelectedMachine] = useState<MachineId | null>(null);
  const [cameraView, setCameraView] = useState<CameraView>('isometrica');
  const [tourStep, setTourStep] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [issues, setIssues] = useState<ValidationIssue[]>(() => validateParams(params));
  const [scenarioResults, setScenarioResults] = useState<ScenarioResult[]>([]);
  const [scenarioDefinitions, setScenarioDefinitions] = useState<ScenarioDefinition[]>(() => SCENARIOS.map((scenario) => ({ ...scenario, params: { ...scenario.params } })));
  const [activeScenario, setActiveScenario] = useState<ScenarioId | null>(null);
  const [runningScenario, setRunningScenario] = useState<ScenarioId | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [followedUnitId, setFollowedUnitId] = useState<number | null>(null);

  const speedRef = useRef(speed);
  speedRef.current = speed;

  const containerRef = useRef<HTMLDivElement | null>(null);

  const publish = useCallback(() => {
    setSnapshot(engine.getSnapshot());
  }, [engine]);

  // Bucle de animación: único lugar donde el reloj virtual avanza.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let lastUi = 0;
    let lastChart = 0;

    const tick = (now: number) => {
      const deltaSeconds = Math.min((now - last) / 1000, 0.5);
      last = now;

      if (engine.getStatus() === 'ejecutando' && deltaSeconds > 0) {
        engine.advanceBy(deltaSeconds * speedRef.current);
      }

      if (now - lastUi > 100) {
        lastUi = now;
        setSnapshot(engine.getSnapshot());
      }
      if (now - lastChart > 1000) {
        lastChart = now;
        setChartSnapshot(engine.getSnapshot());
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine]);

  const start = useCallback(() => {
    engine.reset(params);
    engine.start();
    setSummaryOpen(false);
    publish();
  }, [engine, params, publish]);

  const pause = useCallback(() => {
    engine.pause();
    publish();
  }, [engine, publish]);

  const resume = useCallback(() => {
    engine.resume();
    publish();
  }, [engine, publish]);

  const reset = useCallback(() => {
    engine.reset(params);
    publish();
  }, [engine, params, publish]);

  const step = useCallback(() => {
    if (engine.getStatus() === 'lista') engine.start();
    if (engine.getStatus() === 'pausada') engine.resume();
    engine.stepEvent();
    engine.pause();
    publish();
  }, [engine, publish]);

  const runFullShift = useCallback(() => {
    if (engine.getStatus() === 'finalizada' || engine.getStatus() === 'lista') {
      engine.reset(params);
      engine.start();
    }
    engine.runFullShift();
    publish();
  }, [engine, params, publish]);

  const setSpeed = useCallback((next: number) => {
    setSpeedState(next);
    setParams((current) => ({ ...current, speedMultiplier: next }));
  }, []);

  const stopMachine = useCallback(
    (id: MachineId) => {
      engine.stopMachine(id);
      publish();
    },
    [engine, publish],
  );

  const resumeMachine = useCallback(
    (id: MachineId) => {
      engine.resumeMachine(id);
      publish();
    },
    [engine, publish],
  );

  const applyParams = useCallback(
    (next: SimulationParams): boolean => {
      const found = validateParams(next);
      setIssues(found);
      if (found.some((issue) => issue.severity === 'error')) return false;

      setParams(next);
      setActiveScenario(null);
      setSpeedState(next.speedMultiplier);
      engine.reset(next);
      publish();
      return true;
    },
    [engine, publish],
  );

  const restoreDefaults = useCallback(() => {
    const defaults = createDefaultParams();
    applyParams(defaults);
    setSpeedState(defaults.speedMultiplier);
  }, [applyParams]);

  const updateScenario = useCallback((id: ScenarioId, field: keyof SimulationParams, value: number) => {
    setScenarioDefinitions((current) => current.map((scenario) => scenario.id === id
      ? { ...scenario, params: { ...scenario.params, [field]: value } }
      : scenario));
    setScenarioResults([]);
  }, []);

  const copyCurrentToScenario = useCallback((id: ScenarioId) => {
    setScenarioDefinitions((current) => current.map((scenario) => scenario.id === id
      ? { ...scenario, params: { ...params, shiftHours: scenario.params.shiftHours, seed: scenario.params.seed } }
      : scenario));
    setScenarioResults([]);
  }, [params]);

  const updateScenarioCommon = useCallback((field: 'shiftHours' | 'seed', value: number) => {
    setScenarioDefinitions((current) => current.map((scenario) => ({ ...scenario, params: { ...scenario.params, [field]: value } })));
    setScenarioResults([]);
  }, []);

  const loadScenario = useCallback(
    (id: ScenarioId) => {
      const scenario = scenarioDefinitions.find((item) => item.id === id);
      if (!scenario || !applyParams(scenario.params)) return;
      setActiveScenario(id);
      setTourStep(0);
      setSummaryOpen(false);
    },
    [applyParams, scenarioDefinitions],
  );

  const runAllScenarios = useCallback(() => {
    if (scenarioDefinitions.some((scenario) => !isParamsValid(scenario.params))) return;
    setRunningScenario('A');
    setScenarioResults(compareScenarios(scenarioDefinitions));
    setRunningScenario(null);
  }, [scenarioDefinitions]);

  const toggleFullscreen = useCallback(() => {
    const element = containerRef.current ?? document.documentElement;
    if (!document.fullscreenElement) {
      void element.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => undefined);
    } else {
      void document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Arranque automático: al abrir la aplicación la fábrica empieza a producir
  // sola, para que se vea el proceso sin tener que pulsar nada.
  const [autoStarted, setAutoStarted] = useState(false);
  useEffect(() => {
    if (autoStarted) return;
    const timer = window.setTimeout(() => {
      engine.reset(params);
      engine.start();
      setAutoStarted(true);
      setSnapshot(engine.getSnapshot());
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [autoStarted, engine, params]);
  // Al cerrar la jornada se muestra automáticamente el resumen final.
  useEffect(() => {
    if (snapshot.status === 'finalizada') setSummaryOpen(true);
  }, [snapshot.status]);

  const followUnit = useCallback((id: number | null) => setFollowedUnitId(id), []);
  const followLatest = useCallback(() => {
    const active = engine.getRenderUnits();
    const last = active.at(-1);
    setFollowedUnitId(last ? last.id : engine.getLastUnitId() || null);
  }, [engine]);

  const openSummary = useCallback(() => setSummaryOpen(true), []);
  const closeSummary = useCallback(() => setSummaryOpen(false), []);

  const value = useMemo<SimulationContextValue>(
    () => ({
      engine,
      snapshot,
      chartSnapshot,
      params,
      issues,
      speed,
      selectedMachine,
      cameraView,
      tourStep,
      isFullscreen,
      scenarioResults,
      scenarioDefinitions,
      activeScenario,
      updateScenario,
      copyCurrentToScenario,
      updateScenarioCommon,
      runningScenario,
      summaryOpen,
      followedUnitId,
      followUnit,
      followLatest,
      openSummary,
      closeSummary,
      start,
      pause,
      resume,
      reset,
      step,
      runFullShift,
      setSpeed,
      stopMachine,
      resumeMachine,
      selectMachine: setSelectedMachine,
      setCameraView,
      setTourStep,
      toggleFullscreen,
      applyParams,
      restoreDefaults,
      loadScenario,
      runAllScenarios,
    }),
    [
      engine,
      snapshot,
      chartSnapshot,
      params,
      issues,
      speed,
      selectedMachine,
      cameraView,
      tourStep,
      isFullscreen,
      scenarioResults,
      scenarioDefinitions,
      activeScenario,
      updateScenario,
      copyCurrentToScenario,
      updateScenarioCommon,
      runningScenario,
      summaryOpen,
      followedUnitId,
      followUnit,
      followLatest,
      openSummary,
      closeSummary,
      start,
      pause,
      resume,
      reset,
      step,
      runFullShift,
      setSpeed,
      stopMachine,
      resumeMachine,
      setCameraView,
      toggleFullscreen,
      applyParams,
      restoreDefaults,
      loadScenario,
      runAllScenarios,
    ],
  );

  return (
    <div ref={containerRef} className="app-shell">
      <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>
    </div>
  );
}

export function useSimulation(): SimulationContextValue {
  const context = useContext(SimulationContext);
  if (!context) throw new Error('useSimulation debe usarse dentro de SimulationProvider');
  return context;
}

/** Indica si la configuración puede aplicarse (sin errores). */
export function useParamsValid(): boolean {
  const { params } = useSimulation();
  return isParamsValid(params);
}
