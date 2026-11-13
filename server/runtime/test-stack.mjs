/** Track the managed stack from startup through the last browser test. */
export function watchTestStack(command, child) {
  let fail;
  const status = { ready: false, error: null, failed: new Promise(resolve => { fail = resolve; }) };
  const record = error => {
    status.error ??= error;
    fail(status.error);
  };
  child.on("error", error => record(new Error(`Failed to start ${command}: ${error.message}`)));
  child.on("exit", (code, signal) => {
    const details = signal ? `signal ${signal}` : `code ${code ?? 1}`;
    const phase = status.ready ? "exited unexpectedly" : "exited before the app was ready";
    record(new Error(`${command} ${phase} (${details})`));
  });
  return status;
}

/** Drain the browser process tree before reporting a stack failure. */
export async function runAgainstTestStack(status, run, stop) {
  if (status.error) throw status.error;
  const running = run();
  const result = await Promise.race([
    running.then(code => ({ code })),
    status.failed.then(error => ({ error })),
  ]);
  if (result.error || status.error) {
    await stop();
    await running.catch(() => {});
    throw result.error ?? status.error;
  }
  return result.code;
}
