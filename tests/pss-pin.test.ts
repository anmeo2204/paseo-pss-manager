import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchKnownRevision, PSS_COMMIT, PSS_GLOBAL_FILES, PSS_KNOWN_REVISIONS, PSS_RELEASE } from "../shared/pss-pin";

describe("PSS pin semantics", () => {
  it("pins MVP Global sync to v1.0.0 tip and includes pilot as a known revision", () => {
    assert.equal(PSS_RELEASE, "v1.0.0");
    assert.equal(PSS_COMMIT, "b5b0c7013783a7528e2e1749dad4317da9c68e59");
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "v1.0.0"));
    assert.ok(PSS_KNOWN_REVISIONS.some((revision) => revision.id === "pilot-18aaeed"));
  });

  it("matches only exact known hash tables", () => {
    const pin = new Map(PSS_GLOBAL_FILES.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(pin)?.id, "v1.0.0");

    const pilot = PSS_KNOWN_REVISIONS.find((revision) => revision.id === "pilot-18aaeed")!;
    const pilotMap = new Map(pilot.files.map((file) => [file.relativePath, file.sha256]));
    assert.equal(matchKnownRevision(pilotMap)?.id, "pilot-18aaeed");

    pin.set("SKILL.md", "deadbeef");
    assert.equal(matchKnownRevision(pin), null);
  });
});
