export interface ScheduleOptions {
  /** The work. It is never started again while it is still going. */
  task: () => Promise<void>;
  everyMinutes: number;
  /** How long after the start the first run begins. */
  firstAfterMs?: number;
  onError?: (error: unknown) => void;
}

export interface Schedule {
  /** True while the task is going. */
  running(): boolean;
  /** No further runs. Resolves when a run that is going has ended. */
  stop(): Promise<void>;
}

/**
 * Runs a task again and again, a fixed time apart. A run that is still going
 * when the next one is due makes that next one wait for the following turn,
 * and a run that fails never ends the schedule.
 */
export function startSchedule(options: ScheduleOptions): Schedule {
  let current: Promise<void> | null = null;
  let stopped = false;

  const turn = () => {
    if (stopped || current) return;
    current = options
      .task()
      .catch((error: unknown) => options.onError?.(error))
      .finally(() => {
        current = null;
      });
  };

  const first = setTimeout(turn, options.firstAfterMs ?? 10_000);
  const every = setInterval(turn, options.everyMinutes * 60_000);

  return {
    running: () => current !== null,
    async stop() {
      stopped = true;
      clearTimeout(first);
      clearInterval(every);
      await current;
    },
  };
}
