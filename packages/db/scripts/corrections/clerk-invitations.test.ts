import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClerkCallFailed, INVITATION_STATUSES } from '../../src/admit/clerk-port';
import { clerkInvitationsPort } from './clerk-invitations';

/**
 * The real Clerk port's own promises (chunk 2w plan D7, "Where the Clerk call lives"), against a
 * mocked `@clerk/backend`: every listing is one call per status, paged to the end; an invitation
 * carries the email and nothing else; a failure carries a status and a code only. Then the two pins:
 * the version `@clerk/nextjs` resolves, and no `@clerk/backend` import in `packages/db/src`.
 */

const calls = vi.hoisted(() => ({
  list: [] as unknown[],
  create: [] as unknown[],
  users: [] as unknown[],
}));
const behaviour = vi.hoisted(() => ({ pages: 1, fail: false }));

vi.mock('@clerk/backend', () => ({
  createClerkClient: () => ({
    users: {
      getUserList: async (params: unknown) => {
        calls.users.push(params);
        return { data: [], totalCount: 0 };
      },
    },
    invitations: {
      getInvitationList: async (params: { offset: number; limit: number; status?: string }) => {
        calls.list.push(params);
        if (behaviour.fail) {
          throw Object.assign(new Error('leak@example.test'), {
            status: 422,
            errors: [{ code: 'form_param_invalid', longMessage: 'leak@example.test' }],
          });
        }
        const page = params.offset / params.limit;
        const n = page < behaviour.pages - 1 ? params.limit : 1;
        return {
          data: Array.from({ length: n }, (_, i) => ({
            id: `inv_${params.status}_${page}_${i}`,
            emailAddress: 'a@example.test',
            status: params.status,
            createdAt: 1,
          })),
          totalCount: 0,
        };
      },
      createInvitation: async (params: unknown) => {
        calls.create.push(params);
        return { id: 'inv_new', emailAddress: 'a@example.test', status: 'pending', createdAt: 2 };
      },
      deleteInvitation: async () => ({}),
    },
  }),
}));

beforeEach(() => {
  calls.list = [];
  calls.create = [];
  calls.users = [];
  behaviour.pages = 1;
  behaviour.fail = false;
});

describe('the real port', () => {
  it('lists every status, revoked included, each with the address as its query', async () => {
    const out = await clerkInvitationsPort('sk_test_x').listInvitations('a@example.test');
    expect(calls.list.map((c) => (c as { status: string }).status)).toEqual([
      ...INVITATION_STATUSES,
    ]);
    expect(calls.list.every((c) => (c as { query: string }).query === 'a@example.test')).toBe(true);
    expect(out).toHaveLength(INVITATION_STATUSES.length);
  });

  it('pages each listing to its end', async () => {
    behaviour.pages = 3;
    const out = await clerkInvitationsPort('sk_test_x').listInvitations('a@example.test');
    expect(calls.list).toHaveLength(3 * INVITATION_STATUSES.length);
    expect(out).toHaveLength(INVITATION_STATUSES.length * (2 * 100 + 1));
  });

  it('fails closed on a listing too long to finish', async () => {
    behaviour.pages = 1000;
    await expect(clerkInvitationsPort('sk_test_x').listPendingInvitations()).rejects.toThrow(
      'code listing_too_long',
    );
  });

  it('sends the email and nothing else: no metadata, notify on, never ignoreExisting', async () => {
    await clerkInvitationsPort('sk_test_x').createInvitation('a@example.test', 14);
    expect(calls.create).toEqual([
      { emailAddress: 'a@example.test', notify: true, ignoreExisting: false, expiresInDays: 14 },
    ]);
  });

  it('a failure carries a status and a code, never the message', async () => {
    behaviour.fail = true;
    const err = await clerkInvitationsPort('sk_test_x')
      .listInvitations('a@example.test')
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ClerkCallFailed);
    expect((err as Error).message).toBe('clerk: status 422, code form_param_invalid');
    expect(JSON.stringify(err)).not.toContain('leak@');
    expect((err as Error).cause).toBeUndefined();
  });
});

const here = fileURLToPath(new URL('.', import.meta.url));
const pkg = join(here, '..', '..');

describe('the pins', () => {
  it('@clerk/backend here is the version @clerk/nextjs resolves', () => {
    const lock = readFileSync(join(pkg, '..', '..', 'pnpm-lock.yaml'), 'utf8');
    const nextjs = lock.match(
      /\n {2}'@clerk\/nextjs@[^\n]*\(next@[^\n]*:\n {4}dependencies:\n {6}'@clerk\/backend': ([0-9.]+)/,
    );
    expect(nextjs, 'the lockfile records @clerk/nextjs → @clerk/backend').not.toBeNull();
    const ours = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    };
    expect(ours.devDependencies['@clerk/backend']).toBe(nextjs![1]);
  });

  it('nothing under packages/db/src imports @clerk/backend (the app never reaches it through @mat-plan/db)', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && readFileSync(path, 'utf8').includes('@clerk/')) {
          offenders.push(path);
        }
      }
    };
    walk(join(pkg, 'src'));
    expect(offenders).toEqual([]);
  });
});
