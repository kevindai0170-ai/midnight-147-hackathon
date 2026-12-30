import { DevTablePage } from './table/DevTablePage';
import { Tavern } from './ui/tavern/Tavern';

export function App() {
  if (new URLSearchParams(window.location.search).get('dev') === 'table') {
    return <DevTablePage />;
  }
  return <Tavern />;
}

export default App;
