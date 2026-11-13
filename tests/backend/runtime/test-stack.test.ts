import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { watchTestStack, runAgainstTestStack } from "@server/runtime/test-stack.mjs"

it.each([false, true])("reports stack exit and drains browsers after readiness=%s", async ready => {
  const child = new EventEmitter()
  const status = watchTestStack("pnpm dev", child)
  status.ready = ready
  let drain!: (code: number) => void
  const run = vi.fn(() => new Promise<number>(resolve => { drain = resolve }))
  const stop = vi.fn(async () => { drain(143) })
  const result = runAgainstTestStack(status, run, stop)
  child.emit("exit", 1, null)
  await expect(result).rejects.toThrow(ready ? "exited unexpectedly (code 1)" : "exited before the app was ready (code 1)")
  expect(stop).toHaveBeenCalledOnce()
})

it("does not launch browsers after the stack has already failed", async () => {
  const child = new EventEmitter(), status = watchTestStack("pnpm dev", child)
  child.emit("error", new Error("spawn failed"))
  const run = vi.fn(), stop = vi.fn()
  await expect(runAgainstTestStack(status, run, stop)).rejects.toThrow("Failed to start pnpm dev: spawn failed")
  expect(run).not.toHaveBeenCalled()
})

it("preserves the browser exit status when the stack remains running", async () => {
  const status = watchTestStack("pnpm dev", new EventEmitter()), stop = vi.fn()
  expect(await runAgainstTestStack(status, async () => 7, stop)).toBe(7)
  expect(stop).not.toHaveBeenCalled()
})

it("stops a running browser process and waits for its exit on stack failure", async () => {
  const { spawn } = await import("node:child_process")
  const browser = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" })
  const exited = new Promise<number>(resolve => browser.once("exit", () => resolve(143)))
  const stack = new EventEmitter(), status = watchTestStack("pnpm dev", stack)
  status.ready = true
  try {
    const result = runAgainstTestStack(status, () => exited, async () => { browser.kill("SIGTERM"); await exited })
    stack.emit("exit", 1, null)
    await expect(result).rejects.toThrow("exited unexpectedly")
    expect(browser.signalCode).toBe("SIGTERM")
  } finally {
    if (browser.exitCode === null && browser.signalCode === null) browser.kill("SIGKILL")
    await exited
  }
})
