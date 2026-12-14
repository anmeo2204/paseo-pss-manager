/** Plugin package version (keep in sync with package.json). */
export const PLUGIN_VERSION = "1.1.0" as const;

/** Official PSS Global Management Skill pin (immutable release commit for tag v1.1.0). */
export const PSS_RELEASE = "v1.1.0" as const;
export const PSS_REPO_URL = "https://github.com/anmeo2204/project-skills-system.git";
/** `git rev-parse v1.1.0^{commit}` — immutable released commit, not mutable main. */
export const PSS_COMMIT = "9cdf3f7703747f2b889f32dc6089ef04c7f8d090";
export const PSS_SKILL_ID = "manage-project-skills" as const;

/** Previous release peeled commit (known revision for safe Update). */
export const PSS_V102_COMMIT = "8408a7ad6318eae66c6505e3153c78b6c5f533a1";
/** Earlier release peeled commit (known revision for safe Update). */
export const PSS_V101_COMMIT = "04f252cb1ec5cb608ed97727de6ff2779c63c168";
/** Earlier release peeled commit (known revision for safe Update). */
export const PSS_V100_COMMIT = "b5b0c7013783a7528e2e1749dad4317da9c68e59";

export type PinFile = {
  relativePath: string;
  sha256: string;
};

/** Supported target pin: Global Update syncs installed content to this release, not to latest upstream. */
export const PSS_GLOBAL_FILES: readonly PinFile[] = [
  {
    relativePath: "SKILL.md",
    sha256: "f46face17b0100a2410ed15066e6420c58ef927ce98b7c0004dba21514cb714d",
  },
  {
    relativePath: "references/capability-assessment.md",
    sha256: "b847b5700574f314e30a2c472ff57476fc375ff085190a8d9c165a37996b81f2",
  },
  {
    relativePath: "references/discovery-review.md",
    sha256: "21480eaf1baa0eab0243cccac6bc67ce4870c54ed75c3607197c60053206158e",
  },
];

/** Exact three-file v1.0.2 package (safe Update source). */
export const PSS_V102_FILES: readonly PinFile[] = [
  {
    relativePath: "SKILL.md",
    sha256: "f46face17b0100a2410ed15066e6420c58ef927ce98b7c0004dba21514cb714d",
  },
  {
    relativePath: "references/capability-assessment.md",
    sha256: "8c02e64e22d0f6aab60588fb7a039b602885412a70075187a9de5390707d42e8",
  },
  {
    relativePath: "references/discovery-review.md",
    sha256: "21480eaf1baa0eab0243cccac6bc67ce4870c54ed75c3607197c60053206158e",
  },
];

/** Exact three-file v1.0.1 package (safe Update source). */
export const PSS_V101_FILES: readonly PinFile[] = [
  {
    relativePath: "SKILL.md",
    sha256: "ec2259018ee26c8f73d1d47dbf6acd0b23eb0659e060dc4f62b56063c06296c9",
  },
  {
    relativePath: "references/capability-assessment.md",
    sha256: "48436ab7a4a6c7ba1f60a308e9b37b092a665550675560f821452637844b586a",
  },
  {
    relativePath: "references/discovery-review.md",
    sha256: "11e80c5a614187014efa128e02e3823572df60bc69f68877a686b0744a92fba9",
  },
];

/** Exact two-file v1.0.0 package (safe Update source). */
export const PSS_V100_FILES: readonly PinFile[] = [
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
 * No automatic latest-version tracking.
 */
export const PSS_KNOWN_REVISIONS: readonly {
  id: string;
  commit: string;
  label: string;
  files: readonly PinFile[];
}[] = [
  {
    id: "v1.1.0",
    commit: PSS_COMMIT,
    label: "PSS v1.1.0",
    files: PSS_GLOBAL_FILES,
  },
  {
    id: "v1.0.2",
    commit: PSS_V102_COMMIT,
    label: "PSS v1.0.2",
    files: PSS_V102_FILES,
  },
  {
    id: "v1.0.1",
    commit: PSS_V101_COMMIT,
    label: "PSS v1.0.1",
    files: PSS_V101_FILES,
  },
  {
    id: "v1.0.0",
    commit: PSS_V100_COMMIT,
    label: "PSS v1.0.0",
    files: PSS_V100_FILES,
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

/** Union of file paths allowed across the pin and known revisions (for inventory safety). */
export function allowedGlobalRelativePaths(
  pinFiles: readonly PinFile[] = PSS_GLOBAL_FILES,
  revisions: readonly { files: readonly PinFile[] }[] = PSS_KNOWN_REVISIONS,
): Set<string> {
  const paths = new Set<string>();
  for (const file of pinFiles) paths.add(file.relativePath);
  for (const revision of revisions) {
    for (const file of revision.files) paths.add(file.relativePath);
  }
  return paths;
}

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
