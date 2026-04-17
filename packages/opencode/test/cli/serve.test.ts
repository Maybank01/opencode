import { describe, expect, test } from "bun:test"
import { EventEmitter } from "node:events"
import { waitForServeShutdown } from "../../src/cli/cmd/serve"

function fakeProcess() {
  const proc = new EventEmitter() as EventEmitter & Pick<NodeJS.Process, "once" | "off" | "exitCode"> & {
    exitCode?: number
  }
  proc.exitCode = undefined
  return proc
}

describe("serve shutdown", () => {
  test("gracefully stops once on SIGTERM", async () => {
    const proc = fakeProcess()
    const calls: string[] = []

    const stopped = waitForServeShutdown(proc, async (signal) => {
      calls.push(signal)
    })

    proc.emit("SIGTERM")
    await stopped

    expect(calls).toEqual(["SIGTERM"])
    expect(proc.exitCode).toBe(143)

    proc.emit("SIGINT")
    expect(calls).toEqual(["SIGTERM"])
  })

  test("preserves an existing exit code during shutdown", async () => {
    const proc = fakeProcess()
    proc.exitCode = 7

    const stopped = waitForServeShutdown(proc, async () => {})

    proc.emit("SIGTERM")
    await stopped

    expect(proc.exitCode).toBe(7)
  })

  test("rejects when graceful shutdown fails", async () => {
    const proc = fakeProcess()
    const error = new Error("shutdown failed")

    const stopped = waitForServeShutdown(proc, async () => {
      throw error
    })

    proc.emit("SIGINT")

    await expect(stopped).rejects.toBe(error)
    expect(proc.exitCode).toBe(130)
  })
})
