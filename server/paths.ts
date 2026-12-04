import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { PSS_SKILL_ID } from "../shared/pss-pin";

export type GlobalLayout = {
  home: string;
  agentsSkillsDir: string;
  targetDir: string;
  stagingRoot: string;
  backupRoot: string;
};

export function defaultGlobalLayout(home = homedir()): GlobalLayout {
  const agentsSkillsDir = join(home, ".agents", "skills");
  return {
    home,
    agentsSkillsDir,
    targetDir: join(agentsSkillsDir, PSS_SKILL_ID),
    stagingRoot: join(tmpdir(), "paseo-pss-manager-staging"),
    backupRoot: join(tmpdir(), "paseo-pss-manager-backups"),
  };
}
