/** Official PSS Global Management Skill pin for M1 (tag v1.0.0 tip). */
export const PSS_RELEASE = "v1.0.0" as const;
export const PSS_REPO_URL = "https://github.com/anmeo2204/project-skills-system.git";
/** `git rev-parse v1.0.0^{commit}` */
export const PSS_COMMIT = "b5b0c7013783a7528e2e1749dad4317da9c68e59";
export const PSS_SKILL_ID = "manage-project-skills" as const;

export const PSS_GLOBAL_FILES = [
  {
    relativePath: "SKILL.md",
    sha256: "dcdd0f40c1ba22c5f2730d4a2063552b727e71a35c98cb3d033270b1badf7f30",
  },
  {
    relativePath: "references/discovery-review.md",
    sha256: "8bcdfaa0163b90e6d764e812683727aeb1173de85048a6b855af6c4490dffc15",
  },
] as const;

/**
 * Documented earlier pilot pin (commit 18aaeed…) differs from v1.0.0 tip hashes.
 * M1 installs the tagged release tip above; see docs/reports/M1-implementation.md.
 */
export const PSS_PILOT_COMMIT_NOTE =
  "Pilot install used commit 18aaeedccf886e58c6dc28aa4981629f75b7311b with different file hashes. A4 sync to release tip was not recorded as completed in PSS docs.";
