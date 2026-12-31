import { GameCanvas } from './components/GameCanvas';
import { DevTablePage } from './table/DevTablePage';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const devMode = params.get('dev');

  if (devMode === 'table') {
    return <DevTablePage />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#0B131E] px-4 py-8 text-slate-100">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#E2B857]">
          Midnight 147 · v0.7 ({devMode ? `dev=${devMode}` : 'feat/physics-table'})
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          午夜 147
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          成员 B 物理球桌 · 一杆致胜随机球型库（10 种）与 12 套固定预设已就绪
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <a
            href="/?dev=table"
            className="rounded-lg border border-[#E2B857] bg-[#E2B857]/15 px-4 py-2 text-sm font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950"
          >
            进入成员 B 物理调试台 (`/?dev=table`)
          </a>
        </div>
      </header>

      <GameCanvas />
    </main>
  );
}

export default App;
