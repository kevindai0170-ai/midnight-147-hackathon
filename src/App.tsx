import { GameCanvas } from './components/GameCanvas';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const devMode = params.get('dev');

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#0B131E] px-4 py-8 text-slate-100">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#E2B857]">
          Midnight 147 · v0.7 Starter ({devMode ? `dev=${devMode}` : 'main'})
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          午夜 147
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          两人协同底座已就绪 · 成员 A (`feat/core-ui`) / 成员 B (`feat/physics-table`)
        </p>
      </header>

      <GameCanvas />
    </main>
  );
}

export default App;
