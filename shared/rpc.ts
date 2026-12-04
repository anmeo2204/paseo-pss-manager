import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { PSS_COMMIT, PSS_RELEASE, PSS_REPO_URL, PSS_SKILL_ID } from "./pss-pin";

const pinSchema = z.strictObject({
  release: z.literal(PSS_RELEASE),
  commit: z.literal(PSS_COMMIT),
  repoUrl: z.literal(PSS_REPO_URL),
  skillId: z.literal(PSS_SKILL_ID),
});

const fileCheckSchema = z.strictObject({
  relativePath: z.string(),
  expectedSha256: z.string(),
  actualSha256: z.string().nullable(),
  matches: z.boolean(),
});

export const globalStatusSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("missing"),
    pin: pinSchema,
    targetPath: z.string(),
    message: z.string(),
  }),
  z.strictObject({
    status: z.literal("installed"),
    pin: pinSchema,
    targetPath: z.string(),
    matchesPin: z.boolean(),
    matchedKnownRevision: z.string().nullable(),
    updateEligible: z.boolean(),
    files: z.array(fileCheckSchema),
    message: z.string(),
    localEditsDetected: z.boolean(),
  }),
  z.strictObject({
    status: z.literal("conflict"),
    pin: pinSchema,
    targetPath: z.string(),
    message: z.string(),
    details: z.array(z.string()),
  }),
  z.strictObject({
    status: z.literal("error"),
    pin: pinSchema,
    targetPath: z.string(),
    message: z.string(),
  }),
]);

export type GlobalStatus = z.infer<typeof globalStatusSchema>;

const mutationResultSchema = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true),
    action: z.enum(["install", "update", "verify"]),
    status: globalStatusSchema,
    backupPath: z.string().nullable(),
    message: z.string(),
  }),
  z.strictObject({
    ok: z.literal(false),
    action: z.enum(["install", "update", "verify"]),
    status: globalStatusSchema.nullable(),
    backupPath: z.string().nullable().optional(),
    restored: z.boolean().optional(),
    message: z.string(),
  }),
]);

export const globalStatusRpc = defineRpc({
  name: "pss.global.status",
  input: z.strictObject({}),
  output: globalStatusSchema,
});

export const globalVerifyRpc = defineRpc({
  name: "pss.global.verify",
  input: z.strictObject({}),
  output: mutationResultSchema,
});

export const globalInstallRpc = defineRpc({
  name: "pss.global.install",
  input: z.strictObject({
    confirmed: z.literal(true),
  }),
  output: mutationResultSchema,
});

export const globalUpdateRpc = defineRpc({
  name: "pss.global.update",
  input: z.strictObject({
    confirmed: z.literal(true),
  }),
  output: mutationResultSchema,
});
