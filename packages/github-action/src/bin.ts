import { EXIT_CODES } from "@consentdiff/core";
import { parseActionInputs, runGitHubAction } from "./action.js";

async function main(): Promise<void> {
  try {
    const inputs = parseActionInputs(process.env);
    const result = await runGitHubAction(inputs);
    process.exitCode = result.exitCode;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`ConsentDiff Action Error: ${message}`);
    process.exitCode = EXIT_CODES.RUNTIME_ERROR;
  }
}

await main();
