# Emergency Superadmin Password Reset

Use this developer-only CLI script if you lose the hidden superadmin password (for example after formatting or changing PCs).

> **Important:** Close **OjorDesk** before running the script so `ojordesk.db` is not locked.

## Quick usage

From `paie-desktop/`:

```bash
npx tsx scripts/reset-superadmin.ts
```

When it finishes, the terminal prints:
- The **Username** (default: `ojor_super`)
- The **new randomly generated Password**
- The path of the **safety copy** created before any change (`ojordesk.pre-superadmin-reset-*.db`)

## Options

| Option | Purpose | Example |
|---|---|---|
| `--user=<name>` | Reset a specific username (default: `ojor_super` or `VITE_OJOR_HIDDEN_ADMIN_USERNAME`) | `npx tsx scripts/reset-superadmin.ts --user=ojor_super` |
| `--password=<pass>` | Set your own password instead of generating one (min 8 characters) | `npx tsx scripts/reset-superadmin.ts --password=MyStrongPass123` |
| `--db=<path>` | Target a specific `.db` file (default: `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db`) | `npx tsx scripts/reset-superadmin.ts --db="D:\OjorDesk-Backup\ojordesk.db"` |

## What it does

1. Creates a safety copy of `ojordesk.db` next to the database.
2. Hashes the new password with the exact same `scrypt` format used by OjorDesk.
3. Updates the superadmin account (or creates it with the `admin` role if missing) and reactivates it.
4. Prints the username and password in the terminal.

## Security notes

- This script is **never** bundled into the shipped `.exe` — it requires physical access to the PC and database file.
- After signing in, store the new password in your password manager (e.g. Bitwarden / KeePassXC).
