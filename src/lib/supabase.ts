import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || SUPABASE_URL
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_ANON_KEY

// Sem as chaves o app mostra uma tela de aviso em vez de quebrar (ver App.tsx)
export const supabaseConfigurado = Boolean(url && key)

// Todas as tabelas do app moram no schema "igreja"
export const supabase = createClient(
  url || 'https://configure-o-env.supabase.co',
  key || 'sem-chave',
  {
    db: { schema: 'igreja' },
    // Nome próprio pra guardar o login: outros sites no mesmo endereço (azaf3.github.io) e no mesmo
    // projeto do Supabase usam o nome padrão, e um login apagava o do outro.
    auth: { storageKey: 'icesp-igreja-login' },
  },
)

// Cliente descartável pra criar o login de outra pessoa sem deslogar quem está usando
export function criarClienteAvulso() {
  return createClient(url, key, {
    db: { schema: 'igreja' },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'avulso-' + Date.now() },
  })
}
