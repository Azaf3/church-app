import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import { SessaoProvider } from './lib/sessao'
import App from './App'
import './fontes.css'
import './styles.css'

// link ou QR code do visitante (…/?visitante): o cadastro já abre como visitante, mesmo depois do login com Google
try { if (new URLSearchParams(location.search).has('visitante')) sessionStorage.setItem('cadastro-tipo', 'visitante') } catch { /* sem storage */ }

// Na demo (página única, sem servidor) as rotas ficam só em memória
const Router = import.meta.env.MODE === 'demo' ? MemoryRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router basename={import.meta.env.MODE === 'demo' ? undefined : import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <SessaoProvider>
        <App />
      </SessaoProvider>
    </Router>
  </StrictMode>,
)
