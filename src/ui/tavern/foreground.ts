import { boothRows, height, roundSeats, roundTables, snooker, width, type Seat } from './world';

// Clip the traveller only. The untouched room artwork shows through, including
// the light fittings and narrow gaps between the backs of adjacent chairs.
export function clipFurniture(ctx:CanvasRenderingContext2D, x:number, y:number, seat?:Seat) {
  function hide(points:number[][]) {
    ctx.beginPath();
    ctx.rect(0,0,width,height);
    for (const [i,[px,py]] of points.entries()) {
      if (i===0) ctx.moveTo(px,py);
      else ctx.lineTo(px,py);
    }
    ctx.closePath();
    ctx.clip('evenodd');
  }

  if (y<snooker.top+24 && x>snooker.left-40) {
    hide([[1083,175],[1092,166],[1486,166],[1496,175],[1496,227],[1083,227]]);
    hide([[1210,116],[1435,116],[1435,128],[1210,128]]);
    for (const cx of [1211,1325,1435]) {
      if (Math.abs(x-cx)>75) continue;
      hide([[-4,0],[4,0],[4,106],[10,109],[10,129],[16,129],[33,149],[28,156],
        [16,159],[-16,159],[-28,156],[-33,149],[-16,129],[-10,129],[-10,109],[-4,106]]
        .map(([dx,py])=>[cx+dx,py]));
    }
  }

  for (const [cx,cy] of boothRows) {
    if (Math.abs(x-cx)>147) continue;
    if (y<cy-48 && y>cy-89) {
      hide([[cx-104,cy-56],[cx-101,cy-70],[cx-86,cy-70],[cx-86,cy-56],
        [cx+83,cy-56],[cx+83,cy-70],[cx+99,cy-70],[cx+102,cy-56],[cx+102,cy],[cx-104,cy]]);
    }
    if (seat?.kind==='bench' && seat.x===cx && Math.abs(y-cy)<20) {
      hide([[cx-44,cy-4],[cx+44,cy-4],[cx+44,cy+31],[cx-44,cy+31]]);
      hide([[cx-12,cy-14],[cx+12,cy-14],[cx+12,cy+8],[cx-12,cy+8]]);
    }
  }

  for (const [cx,cy] of roundTables) {
    if (Math.abs(x-cx)>80 || y>cy+43 || y<cy-35) continue;
    hide([[-37,12],[-28,4],[-11,1],[-11,-14],[11,-14],[11,1],[28,4],[37,12],
      [37,25],[21,34],[-21,34],[-37,25]].map(([dx,dy])=>[cx+dx,cy+dy]));
  }
  for (const [cx,cy] of roundSeats) {
    if (Math.abs(x-cx)>70 || y>cy-15 || y<cy-49) continue;
    // Backrest direction follows each chair in room.png.
    const left=[182,183,605,374,537].includes(cx) || (cx===267 && cy===715);
    const side=cx===587 ? 0 : left ? -1 : 1;
    const ox=cx+side*11;
    hide([[ox-15,cy-32],[ox-10,cy-38],[ox+10,cy-38],[ox+15,cy-32],
      [cx+14,cy+4],[cx-14,cy+4]]);
  }

  if (y>=790 && y<839) {
    for (const [left,right] of [[688,782],[889,982]]) {
      if (x>=left-35 && x<=right+35)
        hide([[left,836],[left+39,836],[left+39,824],[right,802],[right,871],[left,871]]);
    }
  }
}
