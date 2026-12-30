// From the project root: node --experimental-strip-types src/ui/tavern/portable.mjs ../Midnight147
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { loadout, ranks, slotList, slots, stock } from '../../core/tavernShop.ts';
import { playerDeck } from '../../core/playerDeck.ts';
import template from '../../data/test-saves/full-clear.json' with { type: 'json' };

const root = fileURLToPath(new URL('../../../', import.meta.url));
if (!process.argv[2]) throw new Error('请指定一个尚不存在的输出目录');
const dest = resolve(process.argv[2]);
const { wallet, cleared } = template;
const equipped = loadout(wallet);
const deck = playerDeck({ ...wallet, cleared: new Set(cleared) });

// Classic scripts and inline audio work under file:// without a server or special browser flags.
// Leave the large movies and repeated background images as seekable/cacheable sibling files.
const result = await build({
  root, base: './', publicDir: false, logLevel: 'error',
  build: {
    write: false, modulePreload: false, cssCodeSplit: false,
    // A lazy chunk runs after document.currentScript has cleared under file://.
    // Embed its portrait so it never resolves relative to the launch HTML.
    assetsInlineLimit: file => /\.(wav|ogg)$/i.test(file) || file.endsWith('selby-standing.png'),
    rolldownOptions: {
      input: join(root, 'src/main.tsx'),
      output: {
        format: 'iife', codeSplitting: false, entryFileNames: 'assets/game.js',
        assetFileNames: 'assets/[name][extname]',
        // The optional server-side table sound manifest is absent in the offline edition.
        // Scope the empty manifest to this bundle. The browser's own fetch stays unchanged.
        banner: '((fetch) => {',
        footer: "})((url, options) => url === '/assets/audio/manifest.json' ? Promise.resolve(Response.json({events:{}})) : window.fetch(url, options));",
      },
    },
  },
});
const files = [result].flatMap(r => r.output);
const entries = files.filter(file => file.type === 'chunk');
const css = files.filter(file => file.fileName.endsWith('.css'));
if (entries.length !== 1 || css.length !== 1 || files.filter(f => f.fileName.endsWith('.mp4')).length !== 2)
  throw new Error('请检查离线构建中的入口、样式及两段视频');
const html = await readFile(join(root, 'index.html'), 'utf8');
const original = '<script type="module" src="/src/main.tsx"></script>';
if (!html.includes(original)) throw new Error('找不到游戏入口');
const launch = html
  .replace('</head>', '<link rel="stylesheet" href="./' + css[0].fileName + '" />\n  </head>')
  .replace(original, '<script defer src="./' + entries[0].fileName + '"></script>');

const guide = [
  '午夜 147　｜　全装备通关测试档',
  '',
  '1. 将压缩包完整解压到本地文件夹。保留 assets 文件夹，双击「开始游戏.html」。推荐用电脑上的 Edge 或 Chrome 打开。无需安装游戏或联网。',
  '2. 默认有声。若浏览器暂停自动播放，按任意键开始。看完片头或按 Esc 跳过，看到「按任意键继续」后再按一次键。片头、大厅和比赛中都能切换静音。',
  '3. 选「读取存档」→「新建全装备通关档」。每次新建都分配独立位置，已玩的存档会保留。',
  '4. 接着上次玩请点「继续游戏」，或在「读取存档」中按编号和时间选回旧档。选「新游戏」从 30 金币、12 张行动卡开始。',
  '',
  '通关档内有 ' + wallet.coins.toLocaleString('zh-CN') + ' 金币，已击败 ' + cleared.length + ' 位对手，持有 ' + stock.length + ' 件装备与 ' + deck.length + ' 张行动卡。',
  'W A S D 移动，靠近空座按 E 坐下，再按 E 或移动键起身。按 B 换装，按 C 查看牌册。与左侧老板交谈可升级属性或删除行动卡。左下方装备师可购买和置换装备。',
  '点击大厅左上方酒保，选「来一杯」，可重打任意已解锁关卡。击败丁俊晖后进入通关结算和片尾。出现退出提示后，稍候即可观看制作花絮，也可以按任意键退出。',
  '已有通关档时，按 Esc 从大厅返回主菜单，选择「重看片尾」即可再次观看。',
  '',
  '存档保存在当前浏览器。换电脑、换浏览器、移动目录或清除网站数据后，请重新创建测试档。不要用隐私窗口长期游玩。',
  '随包的「全装备通关档.json」与内置初始数据相同，供备份核对。直接选菜单即可，无需手动导入。个人游玩记录不会写回此文件。',
  '',
  '装备清单　｜　每个部位可穿戴一件，★ 为已穿戴',
  ...slotList.flatMap(slot => [
    '', '【' + slots[slot] + '】',
    ...stock.filter(i => i.slot === slot).map(i =>
      (equipped.includes(i.id) ? '★ ' : '　 ') + i.name + '（' + ranks[i.rank] + '）　' + i.effect),
  ]),
];

// Fail on an existing directory so a new build never merges with an old copy.
await mkdir(dirname(dest), { recursive: true });
await mkdir(dest);
await mkdir(join(dest, 'assets'));
for (const file of files)
  await writeFile(join(dest, file.fileName), file.type === 'chunk' ? file.code : file.source);
await writeFile(join(dest, '开始游戏.html'), launch);
await writeFile(join(dest, '全装备通关档.json'), await readFile(join(root, 'src/data/test-saves/full-clear.json')));
await writeFile(join(dest, '全装备通关说明.txt'), '\uFEFF' + guide.join('\r\n') + '\r\n');
console.log(dest, files.length + 3, 'files');
