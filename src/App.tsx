import { lazy, Suspense } from 'react';
import { Tavern } from './ui/tavern/Tavern';

const DevTablePage = lazy(async()=>({default:(await import('./table/DevTablePage')).DevTablePage}));

export function App() {
  if (new URLSearchParams(window.location.search).get('dev') === 'table') {
    return <Suspense fallback={<p>正在加载调试球桌…</p>}><DevTablePage /></Suspense>;
  }
  return <Tavern />;
}

export default App;
