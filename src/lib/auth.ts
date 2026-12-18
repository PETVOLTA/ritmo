// Login, cadastro, "esqueci minha senha" e perfil do atleta na nuvem.
import type { Session } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { getProfile, saveProfile } from './db';
import { RESET_REDIRECT, supabase, supabaseConfigured } from './supabase';
import type { Profile } from './types';

// ---------- sessão ----------
let current: Session | null = null;
let loaded = !supabaseConfigured;
let recovering = false; // entrou pelo link de "esqueci minha senha"
const listeners = new Set<() => void>();
type AuthSnap = { session: Session | null; loaded: boolean; recovering: boolean; enabled: boolean };
let snap: AuthSnap = { session: current, loaded, recovering, enabled: supabaseConfigured };
// Cria um objeto novo a cada mudança: o React só redesenha quando a referência muda.
const emit = () => {
  snap = { session: current, loaded, recovering, enabled: supabaseConfigured };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

if (supabase) {
  void supabase.auth.getSession().then(({ data }) => {
    current = data.session;
    loaded = true;
    emit();
    if (current) void pullProfile();
  });
  supabase.auth.onAuthStateChange((event, session) => {
    current = session;
    loaded = true;
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    if (event === 'SIGNED_IN' && session) void pullProfile();
    emit();
  });
}

export function useAuth(): AuthSnap {
  return useSyncExternalStore(subscribe, () => snap, () => snap);
}

/** Traduz os erros do Supabase para mensagens simples. */
export function authErrorMessage(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/already registered|already exists/i.test(msg)) return 'Já existe uma conta com esse e-mail. Tente entrar ou use "Esqueci minha senha".';
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (/Unable to validate email|invalid email/i.test(msg)) return 'E-mail inválido.';
  if (/network|fetch/i.test(msg)) return 'Sem internet. Confira sua conexão.';
  return msg;
}

export async function signIn(email: string, password: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
}

/** Retorna true se precisa confirmar o e-mail antes de entrar. */
export async function signUp(name: string, email: string, password: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { name: name.trim() } },
  });
  if (error) throw error;
  saveProfile({ name: name.trim() });
  return !data.session;
}

export async function sendPasswordReset(email: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: RESET_REDIRECT });
  if (error) throw error;
}

/** Trata o link do e-mail de recuperação: flowritmo://nova-senha#access_token=...&refresh_token=... */
export async function handleAuthLink(url: string): Promise<boolean> {
  if (!supabase || !url.includes('nova-senha')) return false;
  const frag = url.split('#')[1] ?? url.split('?')[1] ?? '';
  const params = new URLSearchParams(frag);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  const code = params.get('code');
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  } else {
    return false;
  }
  recovering = true;
  emit();
  return true;
}

export async function updatePassword(password: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  recovering = false;
  emit();
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

/** Exclusão de conta (exigência da Apple). Usa a função fr_delete_my_account do banco (não apaga o login de quem administra box no easytime). */
export async function deleteAccount() {
  if (!supabase) return;
  // Garmin: tira a autorização e apaga os treinos recebidos (exigência da Garmin ao excluir a conta)
  await import('./garmin').then((g) => g.disconnectGarmin()).catch(() => null);
  const { error } = await supabase.rpc('fr_delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

// ---------- perfil na nuvem ----------
type CloudProfile = {
  id: string;
  name: string | null;
  weight_kg: number | null;
  height_cm: number | null;
  birth_date: string | null;
  sex: 'M' | 'F' | null;
};

export function profileComplete(p: Profile): boolean {
  return !!(p.name && p.name !== 'Atleta' && p.weight && p.heightCm && p.birthDate && p.sex);
}

export async function pullProfile() {
  if (!supabase || !current) return;
  const { data } = await supabase.from('fr_profiles').select('*').eq('id', current.user.id).maybeSingle<CloudProfile>();
  if (!data) return;
  const patch: Partial<Profile> = {};
  if (data.name) patch.name = data.name;
  if (data.weight_kg) patch.weight = data.weight_kg;
  if (data.height_cm) patch.heightCm = data.height_cm;
  if (data.birth_date) {
    patch.birthDate = data.birth_date;
    patch.birthYear = Number(data.birth_date.slice(0, 4));
  }
  if (data.sex) patch.sex = data.sex;
  saveProfile(patch);
}

export async function pushProfile() {
  if (!supabase || !current) return;
  const p = getProfile();
  const row: CloudProfile = {
    id: current.user.id,
    name: p.name,
    weight_kg: p.weight,
    height_cm: p.heightCm,
    birth_date: p.birthDate,
    sex: p.sex,
  };
  const { error } = await supabase.from('fr_profiles').upsert(row);
  if (error) throw error;
}

export function currentEmail(): string | null {
  return current?.user.email ?? null;
}
