import { AsyncLocalStorage } from "node:async_hooks"
/** Process-level extension hooks, installed only by an executable's composition root.
 * Defaults describe the ordinary app. No feature environment variables are read here.
 */
export interface RuntimePolicy {
  loadEnvironment: boolean
  allowExternalDelivery: boolean
  allowTelemetry: boolean
  allowAgentAuthorization: boolean
  allowCollaborativeNotes: boolean
  assertReady(): void
  shutdown(): Promise<void>
}
const ordinary: RuntimePolicy = {
  loadEnvironment: true, allowExternalDelivery: true, allowTelemetry: true,
  allowAgentAuthorization: true, allowCollaborativeNotes: true,
  assertReady() {}, async shutdown() {},
}
let current = ordinary
const context = new AsyncLocalStorage<Partial<Pick<RuntimePolicy, "allowExternalDelivery" | "allowTelemetry">>>()
/** Request/provisioning scope follows async work without changing ordinary process defaults. */
export function withRuntimeContext<T>(overrides: Partial<Pick<RuntimePolicy, "allowExternalDelivery" | "allowTelemetry">>, work: () => Promise<T>): Promise<T> {
  return context.run({ ...context.getStore(), ...overrides }, work)
}
export function runtimePolicy() { return { ...current, ...context.getStore() } }
export function installRuntimePolicy(policy: RuntimePolicy) {
  const previous = current
  current = policy
  return () => { if (current === policy) current = previous }
}
