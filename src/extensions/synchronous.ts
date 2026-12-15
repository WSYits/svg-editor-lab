/** A JS plugin can violate the synchronous contract even with typed callers. */
export function synchronous<T>(result: T): T {
  if (result instanceof Promise) {
    void result.catch(() => {});
    throw new Error('plugin callback must be synchronous');
  }
  return result;
}
