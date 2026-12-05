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
} from "../shared/pss-pin";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("PSS pin semantics", () => {
  it("pins Global sync to immutable v1.0.1 release commit with three files", () => {
    assert.equal(PSS_RELEASE, "v1.0.1");
    assert.equal(PSS_COMMIT, "04f252cb1ec5cb608ed97727de6ff2779c63c168");
    assert.equal(PSS_GLOBAL_FILES.length, 3);
    assert.ok(PSS_GLOBAL_FILES.some((file) => file.relativePath === "references/capability-assessment.md"));
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "SKILL.md")?.sha256,
      "ec2259018ee26c8f73d1d47dbf6acd0b23eb0659e060dc4f62b56063c06296c9",
    );
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "references/capability-assessment.md")?.sha256,
      "48436ab7a4a6c7ba1f60a308e9b37b092a665550675560f821452637844b586a",
    );
    assert.equal(
      PSS_GLOBAL_FILES.find((file) => file.relativePath === "references/discovery-review.md")?.sha256,
      "11e80c5a614187014efa128e02e3823572df60bc69f68877a686b0744a92fba9",
    );
  });

  it("preserves v1.0.0 and pilot as known revisions for safe Update", () => {
    assert.equal(PSS_V100_COMMIT, "b5b0c7013783a7528e2e1749dad4317da9c68e59");
    assert.equal(PSS_V100_FILES.length, 2);
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.0.1"));
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.0.0"));
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "pilot-18aaeed"));
  });

  it("keeps PLUGIN_VERSION aligned with package.json", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
    assert.equal(PLUGIN_VERSION, pkg.version);
  });

  it("matches only exact known hash tables including two-file v1.0.0", () => {
    const pin = new Map(PSS_GLOBAL_FILES.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(pin)?.id, "v1.0.1");

    const v100 = new Map(PSS_V100_FILES.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(v100)?.id, "v1.0.0");

    const pilot = PSS_KNOWN_REVISIONS.find((revision) => revision.id === "pilot-18aaeed")!;
    const pilotMap = new Map(pilot.files.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(pilotMap)?.id, "pilot-18aaeed");

    pin.set("SKILL.md", "deadbeef");
    assert.equal(matchKnownRevision(pin), null);
  });
});
