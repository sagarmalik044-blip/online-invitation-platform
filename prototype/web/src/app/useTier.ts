import { useSyncExternalStore } from 'react';
import { getTierState, subscribeTier, type TierState } from '../engine/tier';

export function useTier(): TierState {
  return useSyncExternalStore(subscribeTier, getTierState, getTierState);
}
