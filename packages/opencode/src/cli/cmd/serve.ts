import { Server } from "../../server/server"
import { AppRuntime } from "../../effect/app-runtime"
import { Instance } from "../../project/instance"
import { cmd } from "./cmd"
import { withNetworkOptions, resolveNetworkOptions } from "../network"
import { Flag } from "../../flag/flag"

const SHUTDOWN_EXIT_CODE = {
  SIGINT: 130,
  SIGTERM: 143,
} as const

export type ServeShutdownSignal = keyof typeof SHUTDOWN_EXIT_CODE

export function waitForServeShutdown(
  proc: Pick<NodeJS.Process, "once" | "off" | "exitCode">,
  stop: (signal: ServeShutdownSignal) => Promise<void>,
) {
  return new Promise<void>((resolve, reject) => {
    let done = false
    const onSigint = () => handle("SIGINT")
    const onSigterm = () => handle("SIGTERM")

    const cleanup = () => {
      proc.off("SIGINT", onSigint)
      proc.off("SIGTERM", onSigterm)
    }

    const handle = (signal: ServeShutdownSignal) => {
      if (done) return
      done = true
      cleanup()
      proc.exitCode ??= SHUTDOWN_EXIT_CODE[signal]
      stop(signal).then(resolve, reject)
    }

    proc.once("SIGINT", onSigint)
    proc.once("SIGTERM", onSigterm)
  })
}

export const ServeCommand = cmd({
  command: "serve",
  builder: (yargs) => withNetworkOptions(yargs),
  describe: "starts a headless opencode server",
  handler: async (args) => {
    if (!Flag.OPENCODE_SERVER_PASSWORD) {
      console.log("Warning: OPENCODE_SERVER_PASSWORD is not set; server is unsecured.")
    }
    const opts = await resolveNetworkOptions(args)
    const server = await Server.listen(opts)
    console.log(`opencode server listening on http://${server.hostname}:${server.port}`)

    await waitForServeShutdown(process, async () => {
      await server.stop(true)
      await Instance.disposeAll()
      await AppRuntime.dispose()
    })
  },
})
