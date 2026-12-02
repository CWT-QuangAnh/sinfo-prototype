export interface WallBlock {
  n: number; // roadmap block number → /dashboard/block/{n}
  titleKey: string;
  gridArea: string; // row-start / col-start / row-end / col-end
}

export const WALL_BLOCKS: WallBlock[] = [
  { n: 1, titleKey: 'wall.block.claim', gridArea: '1 / 1 / 2 / 3' },
  { n: 2, titleKey: 'wall.block.btcl', gridArea: '1 / 3 / 2 / 6' },
  { n: 3, titleKey: 'wall.block.iqc', gridArea: '1 / 6 / 2 / 10' },
  { n: 4, titleKey: 'wall.block.oqc', gridArea: '2 / 4 / 3 / 8' },
  { n: 5, titleKey: 'wall.block.ipqc', gridArea: '2 / 1 / 3 / 4' },
  { n: 6, titleKey: 'wall.block.plan', gridArea: '2 / 8 / 3 / 11' },
  { n: 7, titleKey: 'wall.block.mold', gridArea: '1 / 10 / 2 / 13' },
  { n: 9, titleKey: 'wall.block.env', gridArea: '2 / 11 / 3 / 13' },
];
