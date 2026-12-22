import type { CountryCode } from '@whensale/core';
import { emptyState, type CountryState, type DailyBudget } from '../model';
import type { Store } from '../ports';

export class MemoryStore implements Store {
  private readonly states = new Map<CountryCode, CountryState>();
  private budget: DailyBudget = { day: '', spentUsd: 0 };

  async load(country: CountryCode): Promise<CountryState> {
    return structuredClone(this.states.get(country) ?? emptyState(country));
  }

  async save(state: CountryState): Promise<void> {
    this.states.set(state.country, structuredClone(state));
  }

  async loadBudget(): Promise<DailyBudget> {
    return { ...this.budget };
  }

  async saveBudget(budget: DailyBudget): Promise<void> {
    this.budget = { ...budget };
  }
}
