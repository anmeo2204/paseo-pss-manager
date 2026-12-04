/** Plugin package version (keep in sync with package.json). */
export const PLUGIN_VERSION = "1.0.0" as const;

/** Official PSS Global Management Skill pin for this MVP (tag v1.0.0 tip). */
export const PSS_RELEASE = "v1.0.0" as const;
export const PSS_REPO_URL = "https://github.com/anmeo2204/project-skills-system.git";
/** `git rev-parse v1.0.0^{commit}` */
export const PSS_COMMIT = "b5b0c7013783a7528e2e1749dad4317da9c68e59";
export const PSS_SKILL_ID = "manage-project-skills" as const;

export type PinFile = {
  relativePath: string;
  sha256: string;
};

/** Supported target pin: Global Update syncs installed content to this release, not to latest upstream. */
export const PSS_GLOBAL_FILES: readonly PinFile[] = [
  {
    relativePath: "SKILL.md",
    sha256: "dcdd0f40c1ba22c5f2730d4a2063552b727e71a35c98cb3d033270b1badf7f30",
  },
  {
    relativePath: "references/discovery-review.md",
    sha256: "8bcdfaa0163b90e6d764e812683727aeb1173de85048a6b855af6c4490dffc15",
  },
];

/**
 * Known, verified historical Global Management Skill file sets.
 * Updates are allowed only from these exact hash tables (or the current pin).
 * Unknown hashes are treated as local/custom modifications and blocked.
 */
export const PSS_KNOWN_REVISIONS: readonly {
  id: string;
  commit: string;
  label: string;
  files: readonly PinFile[];
}[] = [
  {
    id: "v1.0.0",
    commit: PSS_COMMIT,
    label: "PSS v1.0.0",
    files: PSS_GLOBAL_FILES,
  },
  {
    id: "pilot-18aaeed",
    commit: "18aaeedccf886e58c6dc28aa4981629f75b7311b",
    label: "Pilot shared install (18aaeed)",
    files: [
      {
        relativePath: "SKILL.md",
        sha256: "0b551e30b4cb1f13d6b50746685a02cd07ebb2aebe27b680b68892067728eb93",
      },
      {
        relativePath: "references/discovery-review.md",
        sha256: "25a90b7e641cd13df7752d4827c159df8522131e34e53101e4cb64631d55df46",
      },
    ],
  },
];

export function matchKnownRevision(
  actual: ReadonlyMap<string, string>,
  revisions: readonly {
    id: string;
    commit: string;
    label: string;
    files: readonly PinFile[];
  }[] = PSS_KNOWN_REVISIONS,
): { id: string; commit: string; label: string; files: readonly PinFile[] } | null {
  for (const revision of revisions) {
    if (revision.files.length !== actual.size) continue;
    const matched = revision.files.every((file) => actual.get(file.relativePath) === file.sha256);
    if (matched) return revision;
  }
  return null;
}
