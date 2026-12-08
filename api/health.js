import { isKvConfigured, isSupabaseConfigured } from './_store.js';

export default async function handler(_req, res) {
  res.status(200).json({
    ok: true,
    supabaseConfigured: isSupabaseConfigured(),
    kvConfigured: isKvConfigured(),
  });
}
