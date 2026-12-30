const photos = import.meta.glob<string>('./credits/*.webp', {
  eager:true, query:'?url', import:'default',
});

// Keep related pages on one row. Reserve their full height before decoding
// so a slow disk cannot change the speed or position of the roll.
const chapters = [
  {title:'关卡与场景', rows:[
    [['bracket','夜赛对阵路线'], ['floor-plan','酒馆布局草图'], ['interface','对战界面草图']],
  ]},
  {title:'对白与手稿', rows:[
    [['lines-a','球手中英文对白'], ['lines-b','球手语录与人物草图']],
    [['script-a','剧本手稿上页'], ['script-b','剧本手稿下页']],
  ]},
  {title:'现场开发', rows:[
    [['venue','黑客松会场']],
    [['code','球桌调试现场']],
  ]},
  {title:'试玩与交流', rows:[
    [['demo','现场演示']],
    [['discussion','讨论游戏设计']],
    [['playtest','一起试玩']],
  ]},
  {title:'我们', rows:[[['team','制作团队合影']]]},
];

export function Credits() {
  return <section className="credits" aria-label="片尾与制作花絮">
    <div className="end-titles">
      <strong lang="en">THE END</strong>
      <p>制作成员：姚辰栩 戴永昭</p>
    </div>
    <div className="credit-roll">
      {chapters.map(({title,rows})=><section key={title}>
        <h2>{title}</h2>
        {rows.map(row=><div className="photo-row" key={row[0][0]}>
          {row.map(([id,alt])=><img key={id} src={photos['./credits/'+id+'.webp']} alt={alt} decoding="async"/>)}
        </div>)}
      </section>)}
    </div>
  </section>;
}
