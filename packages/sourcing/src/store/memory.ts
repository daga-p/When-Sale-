import type { CountryCode } from '@whensale/core';
import { emptyState, type CountryState } from '../model';
import type { Store } from '../ports';

export class MemoryStore implements Store {
  private readonly states = new Map<CountryCode, CountryState>();

  async load(country: CountryCode): Promise<CountryState> {
    return structuredClone(this.states.get(country) ?? emptyState(country));
  }

  async save(state: CountryState): Promise<void> {
    this.states.set(state.country, structuredClone(state));
  }
}
