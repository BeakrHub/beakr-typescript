/**
 * The agent-session headers a client sends: which session, which run, started by whom.
 *
 * Attribution only, never authorization. The engine records them on every
 * write the request files (its provenance):
 *
 * - `X-Beakr-Session`: the agent's own conversation id (a Claude Code session,
 *   a Codex thread).
 * - `X-Beakr-Run`: a run label inside a session, so one run's writes can be
 *   told apart and undone together.
 * - `X-Beakr-Parent-Session` and `X-Beakr-Parent-Agent`: the session and agent
 *   that started this one (Claude Code running Codex). The engine keeps the
 *   parent agent only beside a parent session, and the parent only when it
 *   differs from the session.
 *
 * The engine accepts a session, run or parent session only when it is 1 to 128
 * characters of `[A-Za-z0-9._:-]` and silently drops any other value. Every
 * value is cleaned the way `beakr-cli` (and the Python SDK) clean one before it
 * is sent: each run of other characters becomes `-`, and it is cut to the
 * limit; a value with nothing left is not sent.
 *
 * An engine that does not know a header ignores it.
 */

/** The engine's limit for a session id, run label or parent session id. */
export const MAX_LABEL_CHARS = 128;
const NOT_LABEL = /[^A-Za-z0-9._:-]+/g;

/** An agent label as the CLI sends one (`claude-code/2.1.283`); the engine keeps 200 characters. */
export const MAX_AGENT_CHARS = 200;
const NOT_AGENT = /[^A-Za-z0-9._:@+/ -]+/g;

/** Environment variables the CLI and the SDKs read for the session and the run (Node only). */
export const SESSION_ENV = "BEAKR_SESSION";
export const RUN_ENV = "BEAKR_RUN";

export const SESSION_HEADER = "X-Beakr-Session";
export const RUN_HEADER = "X-Beakr-Run";
export const PARENT_SESSION_HEADER = "X-Beakr-Parent-Session";
export const PARENT_AGENT_HEADER = "X-Beakr-Parent-Agent";

function trim(value: string, characters: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && characters.includes(value[start]!)) start += 1;
  while (end > start && characters.includes(value[end - 1]!)) end -= 1;
  return value.slice(start, end);
}

/**
 * A session id or run label the engine accepts, or undefined when nothing is left:
 * `"codex thread/7"` becomes `"codex-thread-7"`; past 128 characters it is cut.
 */
export function cleanLabel(value: string | undefined): string | undefined {
  const cleaned = trim(trim((value ?? "").replace(NOT_LABEL, "-"), "-").slice(0, MAX_LABEL_CHARS), "-");
  return cleaned || undefined;
}

/** An agent label the way the CLI sends one, or undefined when nothing is left. */
export function cleanAgent(value: string | undefined): string | undefined {
  const cleaned = trim(trim((value ?? "").replace(NOT_AGENT, "-"), " -").slice(0, MAX_AGENT_CHARS), " -");
  return cleaned || undefined;
}

/** The value `headers` gives `name`, in any letter case. */
export function headerValue(headers: Record<string, string>, name: string): string | undefined {
  const lowered = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowered) return value;
  }
  return undefined;
}

/** Set `name` to `value`, replacing it in any letter case so it is sent once. */
export function setHeader(headers: Record<string, string>, name: string, value: string): void {
  const lowered = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lowered) delete headers[key];
  }
  headers[name] = value;
}

/** A session or run label to send, and whether it came from the environment. */
export interface Label {
  value: string | undefined;
  fromEnvironment: boolean;
}

/**
 * The label for an option: `undefined` means the environment's (`fromEnv`, the
 * variable's value or undefined outside Node); `""` sends none even when it is
 * set. Either way it is cleaned ({@link cleanLabel}).
 */
export function labelOption(option: string | undefined, fromEnv: string | undefined): Label {
  if (option === undefined) {
    const value = cleanLabel(fromEnv);
    return { value, fromEnvironment: value !== undefined };
  }
  return { value: cleanLabel(option), fromEnvironment: false };
}

/** The four session values a transport sends; see {@link putSessionHeaders}. */
export interface SessionAttribution {
  session: Label;
  run: Label;
  parentSession: string | undefined;
  parentAgent: string | undefined;
}

/**
 * Add the run, the session and its parent to `headers`, which already holds the
 * client's `defaultHeaders`. A run or session read from the environment yields to
 * the same header in `defaultHeaders`; one passed as an option replaces it. The
 * parent is sent only when it differs from the session that goes out, and its
 * agent only beside it: the engine keeps them only then.
 */
export function putSessionHeaders(
  headers: Record<string, string>,
  defaultHeaders: Record<string, string>,
  attribution: SessionAttribution,
): void {
  for (const [name, label] of [
    [RUN_HEADER, attribution.run],
    [SESSION_HEADER, attribution.session],
  ] as const) {
    if (!label.value) continue;
    if (label.fromEnvironment && headerValue(defaultHeaders, name)) continue;
    setHeader(headers, name, label.value);
  }
  const { parentSession, parentAgent } = attribution;
  if (!parentSession || parentSession === headerValue(headers, SESSION_HEADER)) return;
  setHeader(headers, PARENT_SESSION_HEADER, parentSession);
  if (parentAgent) setHeader(headers, PARENT_AGENT_HEADER, parentAgent);
}
