export type ProfilePatchInput = {
  fullName: string;
  phone: string | null;
  timezone: string;
};

export function normaliseProfilePatch(input: unknown):
  | { ok: true; value: ProfilePatchInput }
  | { ok: false; error: string };
