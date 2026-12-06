import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  matchKnownRevision,
  PLUGIN_VERSION,
  PSS_COMMIT,
  PSS_GLOBAL_FILES,
  PSS_KNOWN_REVISIONS,
  PSS_RELEASE,
  PSS_V100_COMMIT,
  PSS_V100_FILES,
  PSS_V101_COMMIT,
  PSS_V101_FILES,
} from "../shared/pss-pin";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("PSS pin semantics", () => {
  it("pins Global sync to immutable v1.0.2 release commit with three files", () => {
    assert.equal(PSS_RELEASE, "v1.0.2");
    assert.equal(PSS_COMMIT, "8408a7ad6318eae66c6505e3153c78b6c5f533a1");
    assert.equal(PSS_GLOBAL_FILES.length, 3);
    assert.ok(PSS_GLOBAL_FILES.some((file) => file.relativePath === "references/capability-assessment.md"));
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "SKILL.md")?.sha256,
      "f46face17b0100a2410ed15066e6420c58ef927ce98b7c0004dba21514cb714d",
    );
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "references/capability-assessment.md")?.sha256,
      "8c02e64e22d0f6aab60588fb7a039b602885412a70075187a9de5390707d42e8",
    );
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "references/discovery-review.md")?.sha256,
      "21480eaf1baa0eab0243cccac6bc67ce4870c54ed75c3607197c60053206158e",
    );
  });

  it("preserves v1.0.1, v1.0.0 and pilot as known revisions for safe Update", () => {
    assert.equal(PSS_V101_COMMIT, "04f252cb1ec5cb608ed97727de6ff2779c63c168");
    assert.equal(PSS_V101_FILES.length, 3);
    assert.equal(PSS_V100_COMMIT, "b5b0c7013783a7528e2e1749dad4317da9c68e59");
    assert.equal(PSS_V100_FILES.length, 2);
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.0.2"));
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.0.1"));
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.0.0"));
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "pilot-18aaeed"));
  });

  it("keeps PLUGIN_VERSION aligned with package.json", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
    assert.equal(PLUGIN_VERSION, pkg.version);
  });

  it("matches only exact known hash tables including prior three-file and two-file releases", () => {
    const pin = new Map(PSS_GLOBAL_FILES.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(pin)?.id, "v1.0.2");

    const v101 = new Map(PSS_V101_FILES.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(v101)?.id, "v1.0.1");

    const v100 = new Map(PSS_V100_FILES.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(v100)?.id, "v1.0.0");

    const pilot = PSS_KNOWN_REVISIONS.find((revision) => revision.id === "pilot-18aaeed")!;
    const pilotMap = new Map(pilot.files.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(pilotMap)?.id, "pilot-18aaeed");

    pin.set("SKILL.md", "deadbeef");
    assert.equal(matchKnownRevision(pin), null);
  });
});
