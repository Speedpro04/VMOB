import { criarCliente } from '@vmob/supabase';

export const supabase = criarCliente(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
