import type { Row, User } from "./db.ts";

// One transaction's tenant-scoped view. Only changed records are written back.
export type Account = User & { active: boolean };
export class Workspace {
  records: Row[] = [];
  pendingImage?: { target: string; body: Buffer };
  inserted = new Set<string>();
  changed = new Set<string>();
  requests = new Set<string>();
  owners: Account[] = [];
  created: Account[] = [];
  accessChanges = new Map<string, boolean>();
  usage: Record<string, unknown>[] = [];
}
