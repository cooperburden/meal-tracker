import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

// Secret-key client — bypasses RLS. Only import this from server actions
// or route handlers, and only after verifying the caller's session cookie
// (see src/lib/auth.ts). Never expose this client or its key to the browser.
//
// Lazily constructed so importing this module doesn't throw at build time
// before NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY are set.
let client: SupabaseClient<Database> | undefined;

export function getSupabaseAdmin(): SupabaseClient<Database> {
  if (!client) {
    client = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY!,
      { auth: { persistSession: false } }
    );
  }
  return client;
}
