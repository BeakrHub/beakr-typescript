/**
 * The agent-session headers: session, run, and the session and agent that started it.
 *
 * The engine records `X-Beakr-Session`, `X-Beakr-Run`, `X-Beakr-Parent-Session`
 * and `X-Beakr-Parent-Agent` on every write a request files, and drops a
 * session, run or parent session that is not 1 to 128 characters of
 * `[A-Za-z0-9._:-]` without a word. Before this release the TypeScript SDK sent
 * none of them (only the changelog named `X-Beakr-Session`), so an agent's
 * writes through it carried no session at all.
 */
import { afterEach, describe, expect, it } from "vitest";

import { Transport } from "../src/core.js";
import type { ClientOptions } from "../src/index.js";
import { client, json, mockFetch } from "./helpers.js";

const ATTRIBUTION_HEADERS = [
  "x-beakr-session",
  "x-beakr-run",
  "x-beakr-parent-session",
  "x-beakr-parent-agent",
] as const;

async function sent(options: ClientOptions = {}): Promise<Record<string, string>> {
  const { fetch, calls } = mockFetch([json({ id: "u1" })]);
  const { beakr } = client(fetch, options);
  await beakr.me.get();
  const headers = calls[0]!.headers;
  const out: Record<string, string> = {};
  for (const name of ATTRIBUTION_HEADERS) {
    if (headers[name] !== undefined) out[name] = headers[name]!;
  }
  return out;
}

const ENV_NAMES = ["BEAKR_SESSION", "BEAKR_RUN", "BEAKR_PARENT_SESSION", "BEAKR_PARENT_AGENT"];

afterEach(() => {
  for (const name of ENV_NAMES) delete process.env[name];
});

describe("agent-session headers", () => {
  it("sends each option as its header", async () => {
    expect(
      await sent({ session: "codex-root-1", run: "thread-7", parentSession: "cc-123", parentAgent: "claude-code" }),
    ).toEqual({
      "x-beakr-session": "codex-root-1",
      "x-beakr-run": "thread-7",
      "x-beakr-parent-session": "cc-123",
      "x-beakr-parent-agent": "claude-code",
    });
  });

  it("sends none of them when none is given", async () => {
    expect(await sent()).toEqual({});
  });

  it("exposes the cleaned values on the transport", () => {
    const transport = new Transport({
      apiKey: "k",
      fetch: async () => json({}),
      session: "a b",
      run: "r",
      parentSession: "p",
      parentAgent: "claude-code",
    });
    expect(transport.session).toBe("a-b");
    expect(transport.run).toBe("r");
    expect(transport.parentSession).toBe("p");
    expect(transport.parentAgent).toBe("claude-code");
  });

  it("defaults the session to BEAKR_SESSION and the run to BEAKR_RUN; empty sends none", async () => {
    process.env.BEAKR_SESSION = "env-session";
    process.env.BEAKR_RUN = "nightly-3";
    expect(await sent()).toEqual({ "x-beakr-session": "env-session", "x-beakr-run": "nightly-3" });
    expect(await sent({ session: "mine", run: "r1" })).toEqual({ "x-beakr-session": "mine", "x-beakr-run": "r1" });
    expect(await sent({ session: "", run: "" })).toEqual({});
  });

  it("gives the parent no environment default", async () => {
    process.env.BEAKR_PARENT_SESSION = "p1";
    process.env.BEAKR_PARENT_AGENT = "claude-code";
    expect(await sent()).toEqual({});
  });

  it.each([
    ["codex thread/7", "codex-thread-7"],
    ["  padded  ", "padded"],
    ["019aééb", "019a-b"],
    ["x".repeat(200), "x".repeat(128)],
  ])("cleans %j to what the engine accepts", async (given, expected) => {
    expect(await sent({ session: given, run: given })).toEqual({
      "x-beakr-session": expected,
      "x-beakr-run": expected,
    });
    expect((await sent({ parentSession: given }))["x-beakr-parent-session"]).toBe(expected);
  });

  it("does not send a value with nothing usable left", async () => {
    expect(await sent({ session: "///", run: " ", parentSession: "??", parentAgent: "claude-code" })).toEqual({});
  });

  it("cleans values from the environment too", async () => {
    process.env.BEAKR_SESSION = "my session";
    process.env.BEAKR_RUN = "batch/2026-12-05";
    expect(await sent()).toEqual({ "x-beakr-session": "my-session", "x-beakr-run": "batch-2026-12-05" });
  });

  it("cleans the parent agent like the CLI's agent label", async () => {
    const headers = await sent({ parentSession: "p1", parentAgent: "claude-code/2.1.337\n(x)" });
    expect(headers["x-beakr-parent-agent"]).toBe("claude-code/2.1.337-x");
  });

  it("does not send the parent when it is the session", async () => {
    // The engine keeps the parent only when it differs from the session.
    expect(await sent({ session: "same", parentSession: "same", parentAgent: "claude-code" })).toEqual({
      "x-beakr-session": "same",
    });
  });

  it("does not send the parent agent without a parent session", async () => {
    // The engine keeps the parent agent only beside a parent session.
    expect(await sent({ session: "s1", parentAgent: "claude-code" })).toEqual({ "x-beakr-session": "s1" });
  });

  it("never lets an environment value replace a default header", async () => {
    process.env.BEAKR_SESSION = "from-env";
    process.env.BEAKR_RUN = "env-run";
    expect(
      await sent({ defaultHeaders: { "x-beakr-session": "from-caller", "X-Beakr-Run": "caller-run" } }),
    ).toEqual({ "x-beakr-session": "from-caller", "x-beakr-run": "caller-run" });
  });

  it("lets an explicit option replace a default header, sent once", async () => {
    const headers = await sent({ session: "explicit", defaultHeaders: { "x-beakr-session": "default" } });
    // Two keys differing only in case would be joined into "default, explicit".
    expect(headers["x-beakr-session"]).toBe("explicit");
  });

  it("compares the parent with a session from default headers", async () => {
    expect(await sent({ defaultHeaders: { "X-Beakr-Session": "cc-1" }, parentSession: "cc-1" })).toEqual({
      "x-beakr-session": "cc-1",
    });
  });
});
