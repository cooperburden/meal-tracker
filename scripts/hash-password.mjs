// Generates a bcrypt hash for a new password.
// Usage: node scripts/hash-password.mjs "new password"
// Paste the printed hash into the users table (Supabase Table Editor or SQL editor).
import bcrypt from "bcryptjs";

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/hash-password.mjs "new password"');
  process.exit(1);
}

console.log(bcrypt.hashSync(password, 12));
