import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CountryCode, CountryFeed } from '@whensale/core';
import { emptyState, type CountryState } from '../model';
import type { Store } from '../ports';

/**
 * Keeps each country's state and its published feed as JSON files in a folder.
 * Enough for trial runs. A hosted database takes its place in production.
 */
export class FileStore implements Store {
  constructor(private readonly directory: string) {}

  private statePath(country: CountryCode): string {
    return path.join(this.directory, 'state', `${country.toLowerCase()}.json`);
  }

  feedPath(country: CountryCode): string {
    return path.join(this.directory, 'feed', `${country.toLowerCase()}.json`);
  }

  async load(country: CountryCode): Promise<CountryState> {
    try {
      return JSON.parse(await readFile(this.statePath(country), 'utf8')) as CountryState;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyState(country);
      throw error;
    }
  }

  async save(state: CountryState): Promise<void> {
    await this.write(this.statePath(state.country), state);
  }

  async publish(feed: CountryFeed): Promise<void> {
    await this.write(this.feedPath(feed.country), feed);
  }

  /** Writes to a temporary file first, so a reader never sees half a document. */
  private async write(file: string, data: unknown): Promise<void> {
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`);
    await rename(temporary, file);
  }
}
