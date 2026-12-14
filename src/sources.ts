/**
 * The public source record: where a cited source lives and what it says.
 *
 * One shape for every surface that shows a source -- `knowledge.pages.sources()`,
 * `runs.answer()`, the CLI's `kb sources`/`kb cat` and the MCP server -- so a
 * program reads `filename`, `provider` and `location` the same way wherever the
 * source came from. A port of the Python SDK's `beakr_sdk/sources.py`; keep the
 * two in step. Empty fields are left out, and backend row fields (internal unit,
 * connector or version ids, hashes) are never forwarded.
 */

/** Where the original is: a provider URL or path, or Beakr's own copy (`file_id`). */
export interface SourceLocation {
  url?: string;
  /** Where the source lives (`deals/acme/memo.pdf`); `files.read` takes it, with ` › <unit>`. */
  display_path?: string;
  /** Where the cited passage sits in it: `p. 7`, `slide 3`, `sheet 2, B4:D9`. */
  unit_locator?: string;
  /** The uploader's relative path, when recorded and different from `display_path`. */
  upload_path?: string;
  provider_item_id?: string;
  /** Beakr's copy of the document: `beakr.files.download(file_id)`. */
  file_id?: string;
  /** The version of Beakr's copy the passage was read from. */
  version_id?: string;
}

/**
 * Whose words a source's `evidence.excerpt` is. `quote`: the source's own words,
 * the only kind to show in quotation marks. `description`: Beakr's own wording,
 * such as a description of a figure or a computed value, and words that were not
 * found in the source as written. `person`: a person's attribution, or the words
 * its writer gave for a record in a system outside Beakr.
 */
export type ExcerptKind = "quote" | "description" | "person";

/** Whose words a compact record's excerpt `text` is when they are not the source's own. */
export type PassageExcerptKind = Exclude<ExcerptKind, "quote">;

const EXCERPT_KINDS: readonly ExcerptKind[] = ["quote", "description", "person"];
const PASSAGE_EXCERPT_KINDS: readonly PassageExcerptKind[] = ["description", "person"];

export interface SourceEvidence {
  /** The words the citation rests on; `excerpt_kind` says whose words they are. */
  excerpt?: string;
  /** Whose words `excerpt` is; absent from an engine that predates it. */
  excerpt_kind?: ExcerptKind;
  /** The passage around the quote, when the citation recorded one. */
  context_excerpt?: string;
  locator?: string;
  /**
   * When the source system recorded the quoted part, as that system gave it: an
   * ISO 8601 time with its offset, or a date (`2026-03-04`) for an all-day event.
   */
  source_recorded_at?: string;
  /** @deprecated Use `excerpt_kind`. */
  fidelity?: string;
  /** @deprecated Use `excerpt_kind`. */
  evidence_kind?: string;
  /** @deprecated Use `excerpt_kind`. */
  anchor_status?: string;
}

/** One cited passage of a compact record's document. */
export interface SourceExcerpt {
  citation_key?: string;
  section_id?: string;
  unit_locator?: string;
  text?: string;
  /** Whose words `text` is when they are not the source's own; absent for a quote. */
  excerpt_kind?: PassageExcerptKind;
}

export interface SourceStatus {
  observed_at?: string;
  availability?: string;
  changed_since_cited?: boolean;
}

export interface SourceSection {
  id?: string;
  title?: string;
  event_start?: string;
  event_end?: string;
  date_precision?: string;
}

/**
 * Who wrote an inline `conversation`, `agent_note` or `user_note` citation, by
 * name only: never the person's id (the engine's `citation_filer` public form).
 */
export interface SourceFiledBy {
  user_name?: string;
  agent?: string;
  client?: string;
  run?: string;
  session?: string;
  /** One line for a reader, such as "Jane Doe via claude-code/2.1.304". */
  text?: string;
}

/** The fields of `filed_by` a public record keeps: names, never ids. */
const PUBLIC_FILER_FIELDS = ["user_name", "agent", "client", "run", "session", "text"] as const;

/** One author of a cited file, as its upload recorded it: a name, never an id. */
export interface SourceWrittenByAuthor {
  name: string;
  /** The author matched a member of the organization. */
  org_member?: boolean;
}

/**
 * Who wrote a cited file, as its upload recorded it (`authored_by`). `text` is
 * one line for a reader: "Jane Doe", "Jane Doe and Bob Smith" or "an agent for
 * Jane Doe and Bob Smith".
 */
export interface SourceWrittenBy {
  authors?: SourceWrittenByAuthor[];
  /** An agent wrote the file for these authors (`written_by_agent`). */
  by_agent?: boolean;
  text?: string;
}

/**
 * The record a cited file was made from, in the system it lives in, as its
 * upload stated it (`origin_url`, `origin_title`). `url` is always http or https.
 */
export interface SourceOriginRecord {
  url: string;
  title?: string;
}

export interface SourceRecord {
  /** Opaque; reuse it in a Knowledge write citation. */
  source_ref?: string;
  /** The `{{key}}` token in page or answer text. */
  citation_key?: string;
  name: string;
  filename?: string;
  /** The connector it came from; absent for an uploaded file. */
  provider?: string;
  source_kind?: string;
  /** Page sources: how the source bears on the section (support, qualifies, contradicts). */
  stance?: string;
  location?: SourceLocation;
  evidence?: SourceEvidence;
  status?: SourceStatus;
  section?: SourceSection;
  /** Compact reads: the document's cited passages, each with its token and place. */
  excerpts?: SourceExcerpt[];
  /** Compact reads: how many passages of the document the page cites. */
  cited_passages?: number;
  /**
   * The call that re-reads a connected item. A meeting note, an email or a
   * Slack thread carries its provider's read tool and that item's own id: pass
   * both to `integrations.callTool(tool, arguments)`. A connector file carries a
   * download `handle` and nothing else.
   */
  retrieval?: { tool: string; arguments: Record<string, string | number> };
  /** Who wrote an inline conversation, agent-note or user-note citation, by name only. */
  filed_by?: SourceFiledBy;
  /** A citation of an uploaded file whose upload recorded its authors: who wrote it. */
  written_by?: SourceWrittenBy;
  /** A citation of an uploaded file whose upload linked its original record: that record. */
  origin_record?: SourceOriginRecord;
}

type Row = Record<string, unknown>;

/**
 * `origin_record` as `{ url, title? }` when its url is an http(s) link with a
 * host and no user name or password; undefined otherwise. The engine checks it
 * before sending; this checks again, so a link a caller renders is never
 * `javascript:` or another scheme.
 */
function publicOriginRecord(value: unknown): SourceOriginRecord | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Row;
  const rawUrl = row["url"];
  const rawTitle = row["title"];
  if (typeof rawUrl !== "string") return undefined;
  const url = rawUrl.trim();
  // Whitespace, control and invisible formatting characters (a direction
  // override can make a shown link read as another), and a backslash, which a
  // browser reads as "/".
  // eslint-disable-next-line no-control-regex
  if (!url || /[\s\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\\]/.test(url)) {
    return undefined;
  }
  // Any user info, even an empty one (`https://@host`), as the engine refuses it.
  if (/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*@/i.test(url)) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
  if (!parsed.hostname || parsed.username || parsed.password) return undefined;
  const title = typeof rawTitle === "string" ? rawTitle.split(/\s+/).join(" ").trim() : "";
  return title ? { url, title } : { url };
}

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

const asRow = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};

/** `value` when it is one of the documented `allowed` kinds, else `undefined`. */
function known<K extends string>(value: unknown, allowed: readonly K[]): K | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as K)
    : undefined;
}

function cleaned<T extends object>(value: Record<string, unknown>): T | undefined {
  const kept = Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
  return Object.keys(kept).length ? (kept as T) : undefined;
}

function basename(path: string): string {
  const parts = path.replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] ?? path;
}

/**
 * The call that re-reads a connected item, in its public form.
 *
 * A connector file's retrieval keeps its download `handle` and nothing else. A
 * text connector's item (a Granola note, an email or Slack thread) keeps the
 * provider read tool and its scalar arguments: the item's share link carries a
 * different id that the read tool refuses, so dropping the call left a caller
 * with no way to re-read the item. The API has already limited the tool to a
 * known read; anything nested or empty is still dropped here.
 */
function publicRetrieval(retrieval: Row): SourceRecord["retrieval"] {
  const tool = retrieval["tool"];
  const raw = retrieval["arguments"];
  if (typeof tool !== "string" || !tool || !raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const args = raw as Row;
  if ("handle" in args) {
    const handle = args["handle"];
    return typeof handle === "string" && handle ? { tool, arguments: { handle } } : undefined;
  }
  const entries = Object.entries(args);
  if (!entries.length) return undefined;
  const clean: Record<string, string | number> = {};
  for (const [name, value] of entries) {
    const scalar = (typeof value === "string" && value !== "") || (typeof value === "number" && Number.isInteger(value));
    if (!scalar) return undefined;
    clean[name] = value as string | number;
  }
  return { tool, arguments: clean };
}

/** `Jane Doe`, `Jane Doe and Bob Smith`, `Jane Doe, Bob Smith and Ana Li` (the engine's `display_authors`). */
function displayAuthors(names: string[]): string | undefined {
  if (!names.length) return undefined;
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const squash = (value: unknown): string => String(value ?? "").split(/\s+/).filter(Boolean).join(" ");

/**
 * The stored `meta.written_by` stamp as `SourceWrittenBy`. A page sources row
 * (`GET /v1/knowledge/wiki/pages/{page_id}/sources`) carries a citation's
 * `written_by` as the compiler stored it: one `{ name, user_id?, by_agent? }`
 * entry per author (a list, or a single entry from early dev builds). This is
 * the engine's own mapping (`compiler/source_authorship.public_written_by`): a
 * member is reported as `org_member`, never by id.
 */
function writtenByFromStamp(entries: unknown[]): SourceWrittenBy | undefined {
  const stamped = entries.map(asRow).filter((entry) => squash(entry["name"]) !== "");
  if (!stamped.length) return undefined;
  const authors = stamped.map((entry) => ({ name: squash(entry["name"]), org_member: Boolean(entry["user_id"]) }));
  const byAgent = stamped.some((entry) => entry["by_agent"] === true);
  const names = displayAuthors(authors.map((author) => author.name)) as string;
  return { authors, by_agent: byAgent, text: byAgent ? `an agent for ${names}` : names };
}

/**
 * `written_by` in its public form, from either the `SourceWrittenBy` a Knowledge
 * read's source record carries or the stored stamp a page sources row carries.
 * Each author keeps its `name` and `org_member` only.
 */
function publicWrittenBy(value: unknown): SourceWrittenBy | undefined {
  if (Array.isArray(value)) return writtenByFromStamp(value);
  const row = asRow(value);
  if (!("authors" in row) && !("text" in row)) {
    return squash(row["name"]) ? writtenByFromStamp([row]) : undefined;
  }
  const authors = (Array.isArray(row["authors"]) ? row["authors"] : [])
    .map(asRow)
    .filter((author) => !isEmpty(author["name"]))
    .map((author) => {
      const kept: SourceWrittenByAuthor = { name: String(author["name"]) };
      if (typeof author["org_member"] === "boolean") kept.org_member = author["org_member"];
      return kept;
    });
  const written: SourceWrittenBy = {};
  if (authors.length) written.authors = authors;
  if (typeof row["by_agent"] === "boolean") written.by_agent = row["by_agent"];
  if (!isEmpty(row["text"])) written.text = String(row["text"]);
  return authors.length || written.text ? written : undefined;
}

/** `provider` of a source uploaded to Beakr rather than synced from a connector. */
export const UPLOAD_PROVIDER = "upload";

/** Keep only the public source contract; never forward backend row fields. */
export function publicSource(source: Row, citationKey?: string): SourceRecord {
  const meta = asRow(source["meta"]);
  const location = asRow(source["location"]);
  const evidence = asRow(source["evidence"]);
  const status = asRow(source["status"]);
  const section = asRow(source["section"]);
  const retrieval = asRow(source["retrieval"]);

  const first = (...keys: string[]): unknown => {
    for (const key of keys) {
      if (!isEmpty(source[key])) return source[key];
      if (!isEmpty(meta[key])) return meta[key];
    }
    return undefined;
  };
  const str = (value: unknown): string | undefined => (isEmpty(value) ? undefined : String(value));

  const name = String(first("name", "source_title", "title") ?? "Untitled source");
  const kind = str(first("source_kind", "unit_kind", "type", "source_type"));
  const path = str(location["display_path"] ?? first("display_path", "path", "local_path"));
  let filename = str(first("filename", "file_name"));
  if (!filename && path) filename = basename(path);
  if (!filename && ["file", "document", "artifact"].includes((kind ?? "").toLowerCase())) filename = name;
  const fileIdValue = first("artifact_id");
  // Every document Beakr holds (uploaded or synced) is a file whose bytes
  // files.download(id) returns; its artifact_id is that public id.
  const fileId = str(location["file_id"] ?? (typeof fileIdValue === "string" ? fileIdValue : undefined));
  const url = str(location["url"] ?? first("url", "web_view_url", "full_text_url", "pdf_url"));
  let provider = str(first("provider", "source_provider"));
  // A file Beakr holds itself: no connector to name, no original elsewhere.
  if (!provider && (first("origin") === "upload" || (fileId && !url))) provider = UPLOAD_PROVIDER;

  const item: Record<string, unknown> = {
    source_ref: str(first("source_ref")),
    citation_key: citationKey ?? str(first("citation_key", "key")),
    name,
    filename,
    provider,
    source_kind: kind,
    stance: typeof source["stance"] === "string" ? source["stance"] : undefined,
    location: cleaned<SourceLocation>({
      url,
      display_path: path,
      unit_locator: str(location["unit_locator"]),
      upload_path: str(location["upload_path"]),
      provider_item_id: str(location["provider_item_id"] ?? first("provider_file_id", "remote_file_id")),
      file_id: fileId,
      version_id: fileId ? str(location["version_id"]) : undefined,
    }),
    evidence: cleaned<SourceEvidence>({
      excerpt: str(evidence["excerpt"] ?? first("excerpt", "excerpt_text", "quote")),
      excerpt_kind: known(evidence["excerpt_kind"] ?? first("excerpt_kind"), EXCERPT_KINDS),
      // A page sources row carries these two beside `excerpt`.
      context_excerpt: str(evidence["context_excerpt"] ?? first("context_excerpt")),
      locator: str(evidence["locator"] ?? first("locator", "chunk_ref")),
      source_recorded_at: str(evidence["source_recorded_at"] ?? first("source_recorded_at")),
      fidelity: str(evidence["fidelity"] ?? first("fidelity")),
      evidence_kind: str(evidence["evidence_kind"] ?? first("evidence_kind")),
      anchor_status: str(evidence["anchor_status"] ?? first("anchor_status")),
    }),
    status: cleaned<SourceStatus>({
      observed_at: str(status["observed_at"] ?? first("observed_at")),
      availability: str(status["availability"] ?? first("source_availability")),
      changed_since_cited:
        "changed_since_cited" in status ? status["changed_since_cited"] : first("source_moved"),
    }),
    section: cleaned<SourceSection>({
      id: str(section["id"] ?? source["section_id"]),
      title: str(section["title"] ?? first("section_title")),
      event_start: str(section["event_start"] ?? first("event_start")),
      event_end: str(section["event_end"] ?? first("event_end")),
      date_precision: str(section["date_precision"] ?? first("date_precision")),
    }),
  };
  // A compact record carries its document's passages as `excerpts`, each with
  // its token and where it sits, and how many it cites. Dropping them left a
  // Sources listing with no excerpt for compact reads.
  const excerpts = (Array.isArray(source["excerpts"]) ? source["excerpts"] : [])
    .map(asRow)
    .filter((excerpt) => !isEmpty(excerpt["text"]))
    .map((excerpt) => {
      const passage = Object.fromEntries(
        (["citation_key", "section_id", "unit_locator", "text"] as const)
          .filter((key) => !isEmpty(excerpt[key]))
          .map((key) => [key, String(excerpt[key])]),
      ) as SourceExcerpt;
      const kind = known(excerpt["excerpt_kind"], PASSAGE_EXCERPT_KINDS);
      if (kind) passage.excerpt_kind = kind;
      return passage;
    });
  if (excerpts.length) item["excerpts"] = excerpts;
  if (typeof source["cited_passages"] === "number" && Number.isInteger(source["cited_passages"])) {
    item["cited_passages"] = source["cited_passages"];
  }
  const call = publicRetrieval(retrieval);
  if (call) item["retrieval"] = call;
  // Who wrote an inline citation; a page sources row carries it in `meta`.
  const filer = asRow(first("filed_by"));
  const filedBy = cleaned<SourceFiledBy>(
    Object.fromEntries(PUBLIC_FILER_FIELDS.map((field) => [field, str(filer[field])])),
  );
  if (filedBy) item["filed_by"] = filedBy;
  // Who wrote a file that records its authors; a page sources row carries the
  // stored stamp, a Knowledge read's record the public object.
  const writtenBy = publicWrittenBy(first("written_by"));
  if (writtenBy) item["written_by"] = writtenBy;
  // The record an uploaded file was made from; a page sources row carries it in
  // `meta`. Not `origin`, which says how a source came in ("upload").
  const originRecord = publicOriginRecord(first("origin_record"));
  if (originRecord) item["origin_record"] = originRecord;
  return Object.fromEntries(Object.entries(item).filter(([, v]) => !isEmpty(v))) as unknown as SourceRecord;
}

/**
 * The command that fetches a source's bytes when it has no original to link to.
 * A connector file's original lives with its provider (`location.url`); an
 * uploaded file exists only in Beakr, so it is read back by its file id.
 */
export function downloadHint(record: SourceRecord): string | undefined {
  const location = record.location ?? {};
  if (!location.file_id || location.url) return undefined;
  return `beakr files download ${location.file_id}`;
}

/** One line saying where a source lives: `filename · provider · url-or-path`. */
export function sourceWhere(record: SourceRecord): string {
  const location = record.location ?? {};
  const label = record.filename ?? record.name;
  const parts = [label, record.provider].filter(Boolean) as string[];
  if (location.url) parts.push(location.url);
  // A path that is just the filename again says nothing new.
  else if (location.display_path && location.display_path !== label) parts.push(location.display_path);
  const hint = downloadHint(record);
  if (hint) parts.push(`file ${location.file_id} (\`${hint}\`)`);
  return parts.join(" · ");
}
