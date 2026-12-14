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
  PSS_V102_COMMIT,
  PSS_V102_FILES,
} from "../shared/pss-pin";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("PSS pin semantics", () => {
  it("pins Global sync to immutable v1.1.0 release commit with three files", () => {
    assert.equal(PSS_RELEASE, "v1.1.0");
    assert.equal(PSS_COMMIT, "9cdf3f7703747f2b889f32dc6089ef04c7f8d090");
    assert.equal(PSS_GLOBAL_FILES.length, 3);
    assert.ok(PSS_GLOBAL_FILES.some((file) => file.relativePath === "references/capability-assessment.md"));
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "SKILL.md")?.sha256,
      "f46face17b0100a2410ed15066e6420c58ef927ce98b7c0004dba21514cb714d",
    );
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "references/capability-assessment.md")?.sha256,
      "b847b5700574f314e30a2c472ff57476fc375ff085190a8d9c165a37996b81f2",
    );
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "references/discovery-review.md")?.sha256,
      "21480eaf1baa0eab0243cccac6bc67ce4870c54ed75c3607197c60053206158e",
    );
  });

  it("preserves v1.0.2, v1.0.1, v1.0.0 and pilot as known revisions for safe Update", () => {
    assert.equal(PSS_V102_COMMIT, "8408a7ad6318eae66c6505e3153c78b6c5f533a1");
    assert.equal(PSS_V102_FILES.length, 3);
    assert.equal(
      PSS_V102_FILES.find((file) => file.relativePath === "references/capability-assessment.md")?.sha256,
      "8c02e64e22d0f6aab60588fb7a039b602885412a70075187a9de5390707d42e8",
    );
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.1.0"));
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
    assert.equal(matchKnownRevision(pin)?.id, "v1.1.0");

    const v102 = new Map(PSS_V102_FILES.map((file) => [file.relativePath, file.sha256]));
    // v1.0.2 install is a known older revision (not the pin), so status reports updateEligible.
    assert.equal(matchKnownRevision(v102)?.id, "v1.0.2");
    assert.ok(PSS_V102_FILES.some((file) => pin.get(file.relativePath) !== file.sha256));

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
