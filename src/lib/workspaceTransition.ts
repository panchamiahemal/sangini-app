/**
 * Epoch-guarded async workspace transition helper (Stage 3.4.2 Round 2).
 *
 * Prevents any stale asynchronous hydration, Demo-exit, or error handler from
 * mutating the current workspace after a newer transition (e.g. `enterDemoMode()`
 * or `resetDemoData()`) has incremented the monotonic epoch.
 */

export interface EpochRef {
  current: number;
}

export type TransitionOutcome<T> =
  | { applied: true; epoch: number; value: T }
  | { applied: false; reason: "stale" }
  | { applied: false; reason: "error"; error: unknown };

export async function runGuardedWorkspaceTransition<T>(params: {
  epochRef: EpochRef;
  run: () => Promise<T>;
  onSuccess: (value: T, isCurrent: () => boolean) => void;
  onError: (error: unknown, isCurrent: () => boolean) => void;
}): Promise<TransitionOutcome<T>> {
  const opEpoch = params.epochRef.current + 1;
  params.epochRef.current = opEpoch;
  const isCurrent = () => params.epochRef.current === opEpoch;

  try {
    const value = await params.run();
    if (!isCurrent()) {
      return { applied: false, reason: "stale" };
    }
    params.onSuccess(value, isCurrent);
    return { applied: true, epoch: opEpoch, value };
  } catch (error) {
    if (!isCurrent()) {
      return { applied: false, reason: "stale" };
    }
    params.onError(error, isCurrent);
    return { applied: false, reason: "error", error };
  }
}
