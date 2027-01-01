import { describe, expect, test } from 'bun:test';
import { canStyleClusterBadges } from './clusterControls';

const livePlaces = [
  {
    id: 'place-1',
    coordinate: { latitude: 52.23, longitude: 21.01 },
    price: 100,
    isHot: false,
  },
];

describe('cluster style control', () => {
  const modes = [
    ['native badges', undefined],
    ['custom JSX badges', livePlaces],
    ['empty custom JSX dataset', []],
  ];
  const clustering = [
    ['enabled', { clusteringEnabled: true }],
    ['disabled', { clusteringEnabled: false }],
    ['unspecified', {}],
    ['absent options', undefined],
  ];
  for (const [label, advanced] of clustering) {
    for (const [mode, places] of modes) {
      test(`${label} clustering with ${mode}`, () => {
        expect(canStyleClusterBadges({ advanced, livePlaces: places })).toBe(
          label === 'enabled' && mode === 'native badges',
        );
      });
    }
  }
});
