# Test / demo accounts

Source of truth: `prisma/seed.ts` (Supabase Auth users and app profiles) and this document. Backend owns the seed data and the live database rows.

The Demo Accounts panel was removed from `/sign-in` (`src/app/(auth)/sign-in/page.tsx`) in Phase 1 frontend hardening. Those emails and the shared password no longer ship in the client bundle. Do not put them back in client code.

> **Security note:** the shared demo password was previously committed here, in `prisma/seed.ts`,
> and shown on the `/sign-in` page. This repository is public, so that password is exposed in git
> history. Treat these accounts as compromised until they are purged or their passwords are rotated.
> See `docs/runbooks/demo-accounts.md`.

---

## Fake workers

| Name | Role | Email | Profile ID |
|------|------|-------|------------|
| Sarah Johnson | Hygienist | `sarah@test.com` | `a0000000-0000-0000-0000-000000000001` |
| Michael Chen | Assistant | `michael@test.com` | `a0000000-0000-0000-0000-000000000002` |
| Emily Torres | Dentist | `emily@test.com` | `a0000000-0000-0000-0000-000000000003` |

---

## Fake claimed clinics (demo practices)

| Name | Contact (seed) | Email | Phone | Address | Profile ID |
|------|----------------|-------|-------|---------|------------|
| Boise Family Dentistry | Dr. Robert Hayes | `boise@test.com` | (208) 555-0101 | 1234 Main St, Boise, ID 83702 | `b0000000-0000-0000-0000-000000000001` |
| Eagle Road Dental | Dr. Lisa Park | `eagle@test.com` | (208) 555-0202 | 5678 Eagle Rd, Eagle, ID 83616 | `b0000000-0000-0000-0000-000000000002` |
| Meridian Smiles | Dr. James Wilson | `meridian@test.com` | (208) 555-0303 | 9012 Fairview Ave, Meridian, ID 83642 | `b0000000-0000-0000-0000-000000000003` |

**Notes**

- Boise Family Dentistry is seeded with **premium** tier.
- Seed also creates sample **jobs**, **applications**, and **reviews** tied to these three clinics and the three workers.
- Fingerprints for a future purge: `@test.com` emails, `(208) 555-0…` phones, deterministic IDs above.

---

## Related seed job IDs (optional purge)

| Job ID | Clinic | Title (seed) |
|--------|--------|--------------|
| `c0000000-0000-0000-0000-000000000001` | Boise Family Dentistry | Dental Hygienist |
| `c0000000-0000-0000-0000-000000000002` | Boise Family Dentistry | Dental Assistant |
| `c0000000-0000-0000-0000-000000000003` | Boise Family Dentistry | Dental Hygienist |
| `c0000000-0000-0000-0000-000000000004` | Eagle Road Dental | Dental Assistant |
| `c0000000-0000-0000-0000-000000000005` | Eagle Road Dental | Dental Hygienist |
| `c0000000-0000-0000-0000-000000000006` | Meridian Smiles | Temporary Dentist |
| `c0000000-0000-0000-0000-000000000007` | Meridian Smiles | Dental Assistant |

Application IDs: `d0000000-0000-0000-0000-000000000001` … `008`  
Review IDs: `e0000000-0000-0000-0000-000000000001` … `007`

---

## Not "fake logins" (directory seed — leave alone for now)

`prisma/seed.ts` also inserted many **unclaimed** real-ish Treasure Valley clinic names (IDs `b0000000-…0004` through `…0032`). Those are early directory pre-listings, not demo logins. Later imports/scrapes added more clinics. **Do not bulk-delete seed clinic IDs** unless you intend to wipe directory data.

---

## Removing test data

Decision (Jody, Dec 16, 2026): delete all 6 demo accounts and replace them with new test data
(`docs/runbooks/test-data.md`). The new accounts use `@tempchair.test` and `is_test = true`; their
passwords are never stored in this repository.


Use the targeted purge script, **not** the seed: see `docs/runbooks/demo-accounts.md`.
Never re-run `prisma/seed.ts` on production (it `deleteMany`s all workers and clinics first).
The Demo Accounts UI on `/sign-in` has already been removed. Do not restore it.

Last verified present in production DB: 2026-07-08.
