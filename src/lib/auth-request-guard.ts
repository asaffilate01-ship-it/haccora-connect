/** A newer auth or workspace request invalidates all earlier responses. */
export function createAuthRequestGuard() {
  let version = 0;
  return {
    begin: () => ++version,
    isCurrent: (candidate: number) => candidate === version,
  };
}
