import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import './index.css'

// Portal hanya punya tema terang. Beri tahu browser agar tidak menggelapkan halaman secara otomatis
// (mode gelap paksa di Chrome/Samsung Internet HP). Dipasang dari sini supaya tidak bergantung pada index.html.
if (!document.querySelector('meta[name="color-scheme"]')) {
  const meta = document.createElement('meta')
  meta.name = 'color-scheme'
  meta.content = 'only light'
  document.head.appendChild(meta)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)