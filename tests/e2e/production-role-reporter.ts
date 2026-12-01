import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export default class ProductionRoleReporter implements Reporter {
  private readonly results: Array<{
    project: string;
    test: string;
    status: TestResult["status"];
    retry: number;
    durationMs: number;
  }> = [];

  constructor(private readonly options: { outputFile: string }) {}

  onTestEnd(test: TestCase, result: TestResult) {
    this.results.push({
      project: test.parent.project()?.name ?? "",
      test: test.title,
      status: result.status,
      retry: result.retry,
      durationMs: result.duration,
    });
  }

  async onEnd(result: FullResult) {
    await mkdir(dirname(this.options.outputFile), { recursive: true });
    await writeFile(
      this.options.outputFile,
      JSON.stringify(
        {
          release: process.env.GITHUB_SHA ?? null,
          status: result.status,
          results: this.results,
        },
        null,
        2,
      ) + "\n",
    );
  }
}
