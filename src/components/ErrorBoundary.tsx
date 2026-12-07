/**
 * Barrera de errores de la aplicación.
 *
 * Evita que un fallo de renderizado deje la pantalla en blanco: muestra el
 * mensaje, la traza y un botón para recargar. Se usa tanto para toda la app
 * como solo para la escena 3D, de modo que un problema gráfico no tumbe el
 * dashboard.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Texto que se muestra arriba del mensaje. */
  title?: string;
}

interface State {
  error: Error | null;
  stack: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, stack: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Se guardan ambas trazas: la de React (componentStack) ayuda poco cuando
    // el fallo está en una dependencia gráfica; la de JS lo señala directamente.
    const jsStack = error.stack ?? null;
    this.setState({ stack: jsStack });
    console.error('[PlasticSim]', error, info);
  }

  override render(): ReactNode {
    const { error, stack } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="crash-screen">
        <div className="crash-card">
          <div className="crash-card__title">{this.props.title ?? 'Algo ha fallado'}</div>
          <p className="crash-card__text">
            La interfaz encontró un error en tiempo de ejecución. El mensaje técnico es:
          </p>
          <pre className="crash-card__code">{error.message}</pre>
          {stack && <pre className="crash-card__stack">{stack.slice(0, 1600)}</pre>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.location.reload()}
            >
              Recargar la aplicación
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                void navigator.clipboard?.writeText(
                  `${error.message}\n\n${error.stack ?? ''}\n\n${stack ?? ''}`,
                );
              }}
            >
              Copiar el error
            </button>
          </div>
        </div>
      </div>
    );
  }
}
