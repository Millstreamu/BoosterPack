import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useStore } from './store/store';
import './styles.css';

if (import.meta.env.DEV) (window as unknown as { __store: typeof useStore }).__store = useStore;

class StartupBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  render() {
    if (this.state.error) return <main style={{padding: 24, maxWidth: 680, margin: 'auto'}}>
      <h1>BoosterPack could not open</h1>
      <p>{this.state.error}</p>
      <p>Your saved projects have not been cleared.</p>
      <p><a href="./index.html?recovery=1">Open a fresh workspace</a></p>
      <p><a href="./examples/dungeon-playtest/playtest-v2.boosterpack" download>Download the playtest project</a></p>
    </main>;
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><StartupBoundary><App /></StartupBoundary></StrictMode>,
);
