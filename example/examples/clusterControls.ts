import type { MapScenario } from './types';

export function canStyleClusterBadges(
  scenario: Pick<MapScenario, 'advanced' | 'livePlaces'>,
): boolean {
  return (
    scenario.advanced?.clusteringEnabled === true && scenario.livePlaces == null
  );
}
