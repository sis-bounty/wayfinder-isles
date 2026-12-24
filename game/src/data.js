// Wayfinder Isles — world data: districts, landmarks, roads, quests, rides.
// The tide is the twist: twice a day the sea floods the causeway and the marsh
// shortcut, so the route drawn on your map genuinely redraws itself.

export const WORLD = { w: 3400, h: 2400 };
export const TIDE_CYCLE = 96; // seconds for low -> high -> low

export const DISTRICTS = [
  { name: 'Pinewood',        x: 60,   y: 60,   w: 1040, h: 760,  color: '#8fce7a', label: [330, 150] },
  { name: 'Observatory Hill',x: 1160, y: 60,   w: 1080, h: 640,  color: '#b7dd8f', label: [1700, 150] },
  { name: 'Windmill Fields', x: 2300, y: 60,   w: 1040, h: 760,  color: '#f2d98c', label: [2820, 150] },
  { name: 'Harborlight Port',x: 60,   y: 880,  w: 1040, h: 900,  color: '#f6c98b', label: [330, 960] },
  { name: 'Sunmarket',       x: 1160, y: 760,  w: 1080, h: 1020, color: '#f9e29c', label: [1700, 850] },
  { name: 'Crystal Quarry',  x: 2300, y: 880,  w: 1040, h: 900,  color: '#d9c7a7', label: [2820, 960] },
];

// 12 landmarks. `kind` picks the building art; `stamp` is the passport icon text.
export const LANDMARKS = [
  { id: 'lodge',    name: 'Pinewood Lodge',   x: 420,  y: 430,  kind: 'lodge',    roof: '#8a5a33', stamp: 'PINE' },
  { id: 'observ',   name: 'Observatory',      x: 1700, y: 380,  kind: 'observ',   roof: '#5b7fb8', stamp: 'STAR' },
  { id: 'windmill', name: 'Great Windmill',   x: 2820, y: 430,  kind: 'windmill', roof: '#c65b4e', stamp: 'WIND' },
  { id: 'lighthouse',name:'Lighthouse',       x: 330,  y: 1560, kind: 'lighthouse',roof:'#e0483e', stamp: 'BEAM' },
  { id: 'fish',     name: 'Fish Market',      x: 760,  y: 1400, kind: 'market',   roof: '#2e8fa3', stamp: 'FISH' },
  { id: 'bazaar',   name: 'Sunmarket Bazaar', x: 1700, y: 1240, kind: 'bazaar',   roof: '#e08a2e', stamp: 'SUN' },
  { id: 'clock',    name: 'Clocktower',       x: 2050, y: 950,  kind: 'clock',    roof: '#7a5fb0', stamp: 'TIME' },
  { id: 'bakery',   name: 'Bakery Row',       x: 1320, y: 1560, kind: 'bakery',   roof: '#d96f8e', stamp: 'BUN' },
  { id: 'temple',   name: 'Garden Temple',    x: 980,  y: 760,  kind: 'temple',   roof: '#3f9e6b', stamp: 'LEAF' },
  { id: 'quarry',   name: 'Crystal Quarry',   x: 2820, y: 1400, kind: 'quarry',   roof: '#8fd0d8', stamp: 'GEM' },
  { id: 'dock',     name: 'Ferry Dock',       x: 2400, y: 1900, kind: 'dock',     roof: '#4e7fa8', stamp: 'SAIL' },
  { id: 'fort',     name: 'Old Fort Isle',    x: 3050, y: 2050, kind: 'fort',     roof: '#9a8f7d', stamp: 'FORT' },
];
export const landmarkById = Object.fromEntries(LANDMARKS.map(l => [l.id, l]));

// Road polylines (also the fast surface for bike / scooter / cart).
export const ROADS = [
  [[330,1560],[760,1400],[1320,1560],[1700,1240],[2050,950],[1700,380]],
  [[420,430],[980,760],[1700,1240],[2820,1400]],
  [[2820,430],[2050,950],[1700,1240],[1320,1560],[760,1900],[330,1560]],
  [[420,430],[1700,380],[2820,430]],
  [[2820,1400],[2400,1900]],
  [[1700,1240],[1700,1900],[2400,1900]],
  [[760,1400],[760,1900],[1700,1900]],
  [[980,760],[1320,1560]],
];
// The causeway to Old Fort Isle: dry at low tide, under water at high tide.
export const CAUSEWAY = [[2400,1900],[2720,1980],[3050,2050]];
// Marsh shortcut between Sunmarket and the Quarry: dry at low tide only.
export const MARSH = [[2050,1240],[2400,1300],[2820,1400]];

// River (water) and the southern sea + south-east bay.
export const RIVER = [[1150,0],[1200,500],[1120,1000],[1180,1500],[1100,2000],[1150,2400]];
export const SEA_Y = 2140;
// Wooden bridges where the roads cross the river (always dry).
export const BRIDGES = [
  [[1000, 1510], [1320, 1545]],
  [[1020, 845], [1300, 905]],
  [[1000, 408], [1320, 395]],
];
export const BAY = { x: 2620, y: 1960, rx: 800, ry: 340 };

// 4 rides. Boat floats, the rest roll; each is parked somewhere sensible.
export const VEHICLES = [
  { id: 'bike',    name: 'Courier Bike',  x: 1500, y: 1440, speed: 330, roadBonus: 1.35, color: '#e0483e', water: false },
  { id: 'scooter', name: 'Port Scooter',  x: 860,  y: 1480, speed: 410, roadBonus: 1.25, color: '#2e8fa3', water: false },
  { id: 'cart',    name: 'Horse Cart',    x: 2720, y: 560,  speed: 300, roadBonus: 1.15, color: '#8a5a33', water: false },
  { id: 'boat',    name: 'Tide Boat',     x: 2560, y: 2030, speed: 360, roadBonus: 1.0,  color: '#f2f0e6', water: true },
];

// 9 delivery tasks: pick the parcel up at `from`, carry it to `to`.
// 12 landmarks x 9 tasks x 4 rides = 432 courier journeys.
export const QUESTS = [
  { from: 'bazaar',  to: 'bakery',    item: 'Saffron buns',    giver: 'Mira the baker needs saffron before the noon rush!', reward: 40 },
  { from: 'fish',    to: 'lighthouse',item: 'Lamp oil',        giver: 'Keeper Bram: the beam must not go dark tonight.', reward: 55 },
  { from: 'bakery',  to: 'temple',    item: 'Honey cakes',     giver: 'Sister Wren is setting the garden tea table.', reward: 60 },
  { from: 'lodge',   to: 'observ',    item: 'Star charts',     giver: 'Professor Alba charts a comet at dusk.', reward: 75 },
  { from: 'windmill',to: 'bazaar',    item: 'Golden flour',    giver: 'The bazaar stalls are out of flour again!', reward: 80 },
  { from: 'clock',   to: 'quarry',    item: 'Brass gears',     giver: 'The quarry lift is stuck without these gears.', reward: 95 },
  { from: 'quarry',  to: 'dock',      item: 'Cut crystals',    giver: 'The ferry leaves on the tide — do not miss it!', reward: 100 },
  { from: 'dock',    to: 'fort',      item: 'Signal flags',    giver: 'Old Fort Isle flies new flags at festival time. Mind the tide!', reward: 130 },
  { from: 'fort',    to: 'bazaar',    item: 'Festival lanterns',giver: 'Bring the lanterns home: the Sunmarket festival starts at dusk!', reward: 160 },
];

export const NPC_NAMES = ['Mira','Bram','Wren','Alba','Tomas','Pia','Jonas','Suki','Ravi','Elin','Marco','Noor','Femi','Ada','Lars','Ines','Otto','Yuki'];
export const NPC_LINES = [
  'Mind the tide on the causeway!', 'Best buns on Bakery Row, honestly.',
  'The windmill turned all morning.', 'Saw a comet chart at the Observatory!',
  'Ferry leaves when the water is high.', 'Crystals sing if you tap them.',
  'Your route redraws itself at high tide, you know.',
  'Stamp every landmark for your passport!',
];

export const FEATS = [
  'First delivery', 'Tide walker (cross causeway dry)', 'Sailor (cross by boat)',
  'All 4 rides tried', '6 passport stamps', '12 passport stamps',
  '30 shells found', 'Festival hero (9 deliveries)', 'Speedy (bonus on 3 tasks)',
];
