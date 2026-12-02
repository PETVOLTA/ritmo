// Conexão com o Supabase (login e perfil na nuvem).
// As chaves vêm dos "Secrets" do GitHub na hora de montar o app (EXPO_PUBLIC_...).
// Sem elas, o app funciona em modo local, sem login.
import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabaseConfigured = url.startsWith('https://') && anonKey.length > 20;

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        storage: localStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

/** Endereço para onde o e-mail de "esqueci minha senha" manda o usuário (abre o app). */
export const RESET_REDIRECT = 'flowritmo://nova-senha';
