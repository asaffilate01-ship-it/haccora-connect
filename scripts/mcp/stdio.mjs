import { createProtocol, createReader, runStdio, UK_PROJECT_ORIGIN } from "./readonly-tools.mjs";

if (process.env.HACCORA_INTERNAL_MCP_ENABLED !== "true") {
  process.stderr.write(
    "Haccora read-only MCP is disabled. Configure an authorised user session only after approval.\n",
  );
  process.exitCode = 1;
} else {
  try {
    const read = createReader({
      origin: UK_PROJECT_ORIGIN,
      publishableKey: process.env.HACCORA_MCP_PUBLISHABLE_KEY,
      accessToken: process.env.HACCORA_MCP_ACCESS_TOKEN,
    });
    const handle = createProtocol(read, (name, status) => {
      // Local invocation diagnostics only; do not print token, user, source records or arguments.
      process.stderr.write(
        JSON.stringify({
          event: "haccora_mcp_read",
          tool: name,
          result: status,
          at: new Date().toISOString(),
        }) + "\n",
      );
    });
    await runStdio({ input: process.stdin, output: process.stdout, handle });
  } catch {
    process.stderr.write(
      "Haccora MCP startup or transport failed. No further requests will be processed.\n",
    );
    process.exitCode = 1;
  }
}
