const IconStub = () => null;

const ICON_NAMES = [
  'AlertTriangle',
  'ArrowDownBox',
  'ArrowLeft',
  'ArrowLeftBox',
  'ArrowRightBox',
  'ArrowUpBox',
  'Bookmark',
  'Calendar',
  'Check',
  'ChevronLeft',
  'ChevronRight',
  'Clock',
  'Cross',
  'Crown',
  'Filter',
  'Gears',
  'Globe',
  'Grid',
  'Info',
  'Link',
  'Lock',
  'Menu',
  'Palette',
  'Paper',
  'Pause',
  'Play',
  'Plus',
  'Sparkles',
  'Star',
  'Trash',
  'Unlock',
];

export const papiconsMock = Object.fromEntries(
  ICON_NAMES.map((name) => [name, IconStub])
);
