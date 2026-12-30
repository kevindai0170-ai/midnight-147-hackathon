import type { OpponentId } from './levels';

// Pixel coordinates are on a 26×26 grid. Each player has a separate silhouette,
// with the same light source and three-quarter view as the tavern sprites.
const players = {
  williams: {
    waistcoat: '#b02c40',
    hair: <g>
      <path fill="#151421" d="M3 13V7h1V5h2V3h3V2h6v2h-4v2H9v3H8v5H5v-1z"/>
      <path fill="#674439" d="M4 12V7h1V5h2V4h4v1H9v2H8v5z"/>
      <path fill="#ab8070" d="M4 9V7h1V6h1V5h2v2H7v1H6v2z"/>
      <path fill="#b8876d" d="M9 4h2v2H9zM7 8h2v4H7z"/>
      <path fill="#75605b" d="M8 13h2v3h1v1h3v1h6v-1h2v2h-2v1h-2v1h-6v-1h-2v-1H9v-2H8z"/>
      <path fill="#ad9481" d="M9 15h1v2H9zM11 18h2v1h-2zM15 19h3v1h-3zM20 17h1v1h-1z"/>
    </g>,
  },
  zhao: {
    waistcoat: '#fbf7e5',
    hair: <g>
      <path fill="#090b16" d="M2 13V7h2V5H2V4h4V3h2V2h4V1h5v1h3V1h2v3h2v3h-1v2h-2V8h-2V6h-2v2h-3v1h-4v2H8v3H6v-2H4v1z"/>
      <path fill="#222030" d="M3 9V7h3V5h3V4h3V3h4V2h2v2h3V3h1v3h-2V5h-4v1h-2v1h-4v1H8v3H6V9z"/>
      <path fill="#474059" d="M4 7h3V6h2V5h4v1h-3v1H8v1H4zM15 3h3v1h-3zM20 5h2v1h-2z"/>
      <path fill="#151421" d="M10 8h3v1h-2v1H9v1H8V9h2z"/>
    </g>,
  },
  trump: {
    waistcoat: '#c13437',
    hair: <g>
      <path fill="#221420" d="M3 12V8h1V6H3V4h3V2h3V1h2v1h3V0h2v1h4v1h2v2h2v2h-3V5h-4v1h-4v1h-2v3H9v4H7v-2z"/>
      <path fill="#8e4930" d="M4 12V8h1V6h1V4h2V3h4v1h2V2h5v1h2v1h-4v1h-5v1h-2v3H8v3z"/>
      <path fill="#cf7c41" d="M4 9V7h2V5h2V4h3v2H9v1H7v2zM13 3h3V2h3v2h-6z"/>
      <path fill="#f1b869" d="M6 6h2v1H6zM9 3h2v1H9zM16 2h2v1h-2z"/>
      <path fill="#975637" d="M8 12h2v3h1v1h2v2h6v-1h3v2h-2v1h-2v1h-6v-1h-2v-2H9v-2H8zM15 15h5v1h-5z"/>
      <path fill="#c97c4b" d="M9 14h1v2H9zM11 17h1v2h-1zM13 18h1v1h-1zM15 19h3v1h-3zM20 17h2v1h-2z"/>
    </g>,
  },
  wuyize: {
    waistcoat: '#13714c',
    hair: <g>
      <path fill="#080b13" d="M2 14V7h1V5h2V3h3V2h6V1h5v1h2v2h2v3h1v3h-2V9h-2V7h-2V6h-1v3h-3V7h-1v3h-3v2H8v2H6v-2H4v2z"/>
      <path fill="#1b1b26" d="M3 11V7h1V5h2V4h3V3h6V2h3v1h2v2h2v3h-1V6h-3V5h-2v2h-1V6h-3v2h-2v2H8v1z"/>
      <path fill="#343044" d="M5 9V6h2V5h2V4h5v1h-3v1H8v2H7v1zM16 3h3v1h-3zM19 4h1v2h-1z"/>
      <path fill="#555067" d="M7 5h2v1H7zM10 4h2v1h-2z"/>
    </g>,
  },
  higgins: {
    waistcoat: '#783f91',
    hair: <g>
      <path fill="#171624" d="M3 14V8h1V6h1V5h2V4h2v4H8v5H6v-1H5v2z"/>
      <path fill="#898899" d="M4 12V8h1V6h2V5h1v3H7v4z"/>
      <path fill="#d9d3c9" d="M4 9V8h1V6h2v2H6v1zM6 10h1v2H6z"/>
      <path fill="#ead0a9" d="M10 5h3V4h4v1h-4v1h-3z"/>
      <path fill="#c78060" d="M11 7h6v1h-6zM8 15h2v1H8zM11 16h2v1h-2z"/>
    </g>,
  },
  osullivan: {
    waistcoat: '#363346',
    hair: <g>
      <path fill="#0b0a12" d="M3 16H2v-6H1V8h2V5h2V3h3V1h4v1h2V1h5v1h2v1h2v2h1v3h-3V7h-3V6h-3v1h-3v2h-2v5H9v2H7v-4H5v4z"/>
      <path fill="#24202b" d="M3 11V8h1V6h2V4h3V3h3v1h2V3h3V2h2v2h2v1h2v2h-2V6h-4V5h-4v1h-3v2H8v3H7v-1H5v1z"/>
      <path fill="#444053" d="M4 8h1V6h2V5h3v1H8v1H6v2H4zM11 4h2v1h-2zM16 3h3v1h-3z"/>
      <path fill="#171220" d="M11 9h4v1h2v1h-4v-1h-2zM18 10h2V9h3v2h-5z"/>
      <path fill="#a16657" d="M10 16h1v1h-1zM12 17h1v1h-1zM14 18h1v1h-1zM18 18h1v1h-1zM21 16h1v1h-1z"/>
    </g>,
  },
  selby: {
    waistcoat: '#246349',
    hair: <g>
      <path fill="#170f1d" d="M3 13V6h1V4h3V3h6V2h5V1h4v1h1v4h-1v2h-2V7h-8v1h-2v3H9v3H7v-2H5v1z"/>
      <path fill="#563123" d="M4 12V6h2V5h2V4h6V3h5V2h3v3h-2v1h-8V5h-2v2H9v3H7v2z"/>
      <path fill="#8c4d2b" d="M4 8V7h2V5h3v1H8v1H6v1zM12 4h4V3h4v1h-2v1h-6z"/>
      <path fill="#bf8353" d="M18 3h2v1h-2zM7 5h2v1H7z"/>
      <path fill="#42282a" d="M11 9h3v1h2v1h-3v-1h-2zM19 10V9h3v1z"/>
    </g>,
  },
  ding: {
    waistcoat: '#af2033',
    hair: <g>
      <path fill="#080b14" d="M3 13V8H2V6h2V4h2V2h3V1h2v1h3V1h3v1h3v1h2v2h1v3h-2V7h-2V6h-6v1h-3v2H9v4H7v-1H5v1z"/>
      <path fill="#262433" d="M4 11V7h1V5h2V4h2V3h6V2h2v1h2v1h2v2h-2V5h-6v1h-3V5H9v2H8v4z"/>
      <path fill="#4b4652" d="M5 8V6h2V5h2V4h3v1H9v1H8v1H7v1zM14 3h3v1h-3z"/>
      <path fill="#19111b" d="M11 9h5v1h-5zM19 9h3v1h-3z"/>
      <path fill="#cf7958" d="M10 14h3v1h-3zM20 14h2v1h-2z"/>
    </g>,
  },
};

const question = 'M12 6h8v2h2v2h2v5h-2v2h-2v1h-2v2h-4v-4h2v-1h2v-2h2v-3h-8v3H8v-3h2V8h2zM14 22h4v4h-4z';

function QuestionMark() {
  return <g className="route-question">
    <path d={question} fill="#68798d" stroke="#111926" strokeWidth="2" transform="translate(0 1)" />
    <path d={question} fill="#e4edf2" />
    <path fill="#fff9e1" d="M12 6h8v1h-8zM10 8h2v1h-2zM8 10h2v1H8zM14 22h4v1h-4z" />
  </g>;
}

interface PortraitProps {
  id: OpponentId;
  locked: boolean;
  faceLeft?: boolean;
}

export function OpponentPortrait({ id, locked, faceLeft = false }: PortraitProps) {
  return <svg className="route-portrait" viewBox="0 0 32 32" aria-hidden="true" shapeRendering="crispEdges">
    <path fill="#070c16" d="M4 0h24v2h2v2h2v24h-2v2h-2v2H4v-2H2v-2H0V4h2V2h2z"/>
    <path fill="var(--rim)" d="M5 1h22v2h2v2h2v22h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2z"/>
    <path fill="var(--metal)" d="M1 19h30v8h-2v2h-2v2H5v-2H3v-2H1z"/>
    <path fill="#131727" d="M5 3h22v2h2v22h-2v2H5v-2H3V5h2z"/>
    <path fill="var(--field)" d="M6 4h20v2h2v20h-2v2H6v-2H4V6h2z"/>
    <path fill="#ffefc2" opacity=".12" d="M4 19h2v-2h2v-2h2v-2h2v-2h2V9h2V7h2V5h2V4H6v2H4z"/>
    {locked ? <QuestionMark /> : <PlayerFace id={id} faceLeft={faceLeft} />}
  </svg>;
}

function PlayerFace({ id, faceLeft }: { id: OpponentId; faceLeft: boolean }) {
  const { waistcoat } = players[id];
  const darkShirt = id === 'osullivan';
  return (
    <g transform={faceLeft ? 'translate(29 2) scale(-1 1)' : 'translate(3 2)'}>
      <path fill="#080914" d="M2 25v-3h2v-2h4v-1h3v-2h8v3h2v1h2v2h1v2h-1v1H3v-1z"/>
      <path fill={darkShirt ? '#282533' : '#ece6da'} d="M3 25v-2h2v-2h5v-2h8v2h2v1h2v2h1v2H3z"/>
      <path fill={waistcoat} d="M6 26v-5h4v1h2v2h2v2zM18 26v-3h1v-2h2v5z"/>
      <path fill="#0b0c19" d="M12 21h2v1h2v-1h2v3h-2v-1h-2v1h-2zM15 25h1v1h-1z"/>
      {id === 'zhao' && <path fill="#b82036" d="M12 21h2v1h2v-1h2v3h-2v-1h-2v1h-2z"/>}
      <PlayerHead id={id} />
    </g>
  );
}

function PlayerHead({ id }: { id: OpponentId }) {
  return <>
      <path fill="#160f1a" d="M4 14V8h1V6h2V4h2V3h2V2h7v1h2v1h2v2h1v12h-1v1h-2v1h-2v1h-7v-1H9v-2H7v-1H5v-1H4z"/>
      <path fill="#ce805a" d="M5 14V8h1V6h2V5h2V4h2V3h5v1h3v1h1v2h1v11h-2v1h-2v1h-7v-1H9v-2H8v-1H6v-1H5z"/>
      <path fill="#f5b584" d="M8 14V7h1V5h2V4h2V3h4v1h2v1h2v2h1v10h-2v1h-2v1h-6v-1h-2v-2H9v-2z"/>
      <path fill="#ffd1a1" d="M11 14V7h1V5h2V4h4v1h2v2h1v6h1v3h-3v1h-6v-1h-2z"/>
      <path fill="#f6b784" d="M5 12h3v4H6v-1H5z"/>
      <path fill="#bc7257" d="M6 13h2v2H7v-1H6zM17 14h2v1h-2z"/>
      <path fill="#dc8967" d="M11 14h2v1h-2zM21 14h1v1h-1z"/>
      <path fill="#523133" d="M12 9h4v1h-4zM19 9h3v1h-3z"/>
      <path className="rival-eyes" fill="#100c17" d="M13 11h2v3h-2zM19 11h2v3h-2z"/>
      <path fill="#723c35" d="M15 16h4v1h-4z"/>
      {players[id].hair}
  </>;
}

// Both full-body poses use the same face and waistcoat as the map icon.
export function OpponentSprite({ id, seated }: { id: OpponentId; seated: boolean }) {
  const vest = players[id].waistcoat;
  const shirt = id === 'osullivan' ? '#514858' : '#fff3df';
  const shade = id === 'osullivan' ? '#302936' : '#b2b1bc';
  const tie = id === 'zhao' ? '#b82036' : '#140f1b';
  return <svg viewBox="0 0 38 54" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="#050911" opacity=".7" d="M5 49h28v1h4v2h-4v1H5v-1H1v-2h4z"/>
    {seated ? <>
      {/* Wooden stool, bent knees and shoes */}
      <path fill="#0b0a14" d="M1 36h17v15h-5v-6H7v6H2V40H1z"/>
      <path fill="#825033" d="M3 39h3v11H3zM6 43h8v1H6zM14 39h2v11h-2z"/>
      <path fill="#d29552" d="M2 37h13v2H2zM3 40h1v9H3z"/>
      <path fill="#090a14" d="M6 32h18v2h5v2h2v11h3v1h2v3H17V40H8v-2H6z"/>
      <path fill="#242330" d="M20 35h8v2h1v10h-5v-9h-4z"/>
      <path fill="#41404d" d="M8 34h12v2h3v11h-5v-8H9z"/>
      <path fill="#635968" d="M11 36h9v1h-9zM18 39h1v6h-1zM20 48h4v1h-4zM29 48h3v1h-3z"/>
      {/* Slumped jacket and forearm */}
      <path fill="#0b0915" d="M4 35v-8h2v-4h4v-2h10v5h4v8h-3v2H8v-1z"/>
      <path fill={vest} d="M6 34v-7h2v-3h5v-2h5v6h3v6z"/>
      <path fill="#000" opacity=".28" d="M6 30h2v2h9v2H6z"/>
      <path fill={shade} d="M14 26h5v5h2v3h3v3h-5v-2h-3v-3h-2z"/>
      <path fill={shirt} d="M14 27h4v4h2v2h3v3h-3v-1h-2v-2h-2v-2h-2z"/>
      <path fill="#100e18" d="M22 35h5v2h1v5h-4v-2h-2z"/>
      <path fill="#f7b681" d="M23 36h3v2h1v3h-2v-2h-2z"/>
      <g transform="translate(10 10) rotate(13 13 16)"><g className="rival-bow"><PlayerHead id={id} /></g></g>
    </> : <>
      {/* Trousers and shoes */}
      <path fill="#080913" d="M9 32h17v14h2v2h2v3H18v-9h-1v9H6v-4h2V36h1z"/>
      <path fill="#393746" d="M10 35h14v12h-5v-8h-3v8h-6z"/>
      <path fill="#575260" d="M10 36h2v10h-2zM19 39h1v7h-1zM8 48h5v1H8zM21 48h5v1h-5z"/>
      <path fill="#252435" d="M14 36h9v1h-4v2h-3v7h-2zM22 39h2v7h-2z"/>
      {/* Jacket, bent sleeve and bow tie */}
      <g className="rival-breath">
      <path fill="#090a14" d="M2 30v-5h2v-3h4v-2h5v-2h9v2h4v4h2v3h5v6h-8v3h-5v2h-4v-2H9v-2H5v-2H3v-2z"/>
      <path fill={shade} d="M4 29v-4h2v-2h5v4H9v3h2v3H8v-2H6v-2zM23 22h2v4h2v2h4v4h-7z"/>
      <path fill={shirt} d="M4 28v-3h2v-2h4v4H8v3H6v-2zM25 27h1v2h4v2h-5zM12 20h11v9H12z"/>
      <path fill={vest} d="M10 34V22h3v2h2v2h2v2h2v-2h2v-2h1v-2h2v12h-5v2h-2v-2z"/>
      <path fill="#000" opacity=".22" d="M10 24h2v8h12v2H10z"/>
      <path fill="#ffda93" d="M18 29h1v1h-1zM18 32h1v1h-1zM21 27h3v1h-3z"/>
      <path fill={tie} d="M15 21h2v1h2v-1h2v3h-2v-1h-2v1h-2z"/>
      <path fill="#f5b480" d="M8 30h3v3H8z"/>
      {/* Ash cue with a separate chalked tip and wrap */}
      <g className="rival-grip">
      <path fill="#0a0910" d="M29 9h4v41h-4z"/>
      <path fill="#f6cd89" d="M30 11h2v27h-2z"/>
      <path fill="#6bbecd" d="M30 10h2v1h-2z"/>
      <path fill="#a6643b" d="M30 37h2v12h-2z"/>
      <path fill="#efc375" d="M30 46h2v1h-2z"/>
      <path fill="#0b0a14" d="M27 26h7v7h-7z"/>
      <path fill="#cb8157" d="M28 27h5v5h-5z"/>
      <path fill="#ffd198" d="M28 27h4v3h-4z"/>
      </g>
      <g transform="translate(3 1)"><PlayerHead id={id} /></g>
      </g>
    </>}
  </svg>;
}
