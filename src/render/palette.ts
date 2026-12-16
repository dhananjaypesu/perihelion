export const palette = {
  space: '#05060d',
  spaceGlow: '#0d1024',
  ring: 'rgba(120, 132, 196, 0.22)',
  ringActive: 'rgba(170, 182, 255, 0.45)',
  star: '#ffb347',
  starCore: '#fff3d6',
  ship: '#f4f6ff',
  shard: '#7ef9ff',
  debris: '#8f93b8',
  debrisEdge: '#c4c7e6',
  flare: '#ff5a36',
  text: '#e6e8f5',
  textDim: 'rgba(200, 204, 230, 0.55)',
  accent: '#ffd27a',
} as const;

export const font = (px: number, weight = 500) =>
  `${weight} ${px}px ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`;
