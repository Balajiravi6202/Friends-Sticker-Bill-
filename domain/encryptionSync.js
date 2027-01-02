// Resume only transient failures. Session expiry and storage limits require owner action.
export function syncEncryption({
  run,
  report,
  isSignedIn,
  schedule = setTimeout,
}) {
  let stopped = false;
  let timer;
  let retries = 0;
  async function next() {
    if (stopped || !isSignedIn()) return;
    try {
      const { encryption } = await run();
      if (stopped || !isSignedIn()) return;
      retries = 0;
      report(encryption);
      if (encryption === "pending") timer = schedule(next, 400);
    } catch (error) {
      if (stopped || !isSignedIn()) return;
      const temporary =
        error instanceof TypeError ||
        [408, 429, 500, 502, 503, 504].includes(error.status);
      if (!temporary || retries >= 4) {
        report("paused");
        return;
      }
      report("retrying");
      timer = schedule(next, 2000 * 2 ** retries++);
    }
  }
  next();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
