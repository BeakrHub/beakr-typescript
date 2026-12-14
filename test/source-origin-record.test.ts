// A public source record links the record a cited file was made from (`origin_record`).
//
// The engine (beakr-engine#3660, Octant R3) stamps `origin_record: { url, title? }`
// on every citation of an uploaded file whose upload stated `origin_url`. It is
// not `origin`, which every compiled citation already carries ("upload"). The
// link is the uploader's text, so `publicSource` keeps it only when it is an
// http(s) URL with a host and no user name or password.
// Mirrors the Python SDK's tests/test_upload_origin.py.
import { describe, expect, it } from "vitest";
import { publicSource } from "../src/sources.js";

const LIMS = "https://lims.example.com/batches/42";

describe("publicSource origin_record", () => {
  it("keeps a page sources row's stored record, beside its origin", () => {
    const record = publicSource({
      source_ref: "file:a1",
      source_title: "batch-42.json",
      meta: { origin: "upload", origin_record: { url: LIMS, title: " Batch  42 " } },
    });
    expect(record.origin_record).toEqual({ url: LIMS, title: "Batch 42" });
  });

  it("keeps a Knowledge read's record and leaves out an untitled one's title", () => {
    const record = publicSource({ source_ref: "file:a1", name: "b.json", origin_record: { url: LIMS } });
    expect(record.origin_record).toEqual({ url: LIMS });
  });

  it("drops anything that is not an http(s) link", () => {
    for (const bad of [
      { url: "javascript:alert(1)" },
      { url: "data:text/html,x" },
      { url: "https://user:pw@lims.example.com/x" },
      { url: "/relative/path" },
      { url: "https://lims.example.com/a b" },
      { url: "https://@lims.example.com/x" },
      { url: "https://lims.example.com/\u202ex" },
      { url: "https://evil.example\\.lims.example.com/x" },
      { title: "no link" },
      "upload",
    ]) {
      expect(publicSource({ source_ref: "file:a1", origin_record: bad })).not.toHaveProperty("origin_record");
    }
    expect(publicSource({ source_ref: "file:a1", meta: { origin: "upload" } })).not.toHaveProperty("origin_record");
  });
});
