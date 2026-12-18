import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Preload active route chunk immediately in parallel with session verification
const path = window.location.pathname;
if (path === '/' || path.startsWith('/login')) {
  void import('./pages/LoginPage');
} else {
  void import('./layouts/RootLayout');
  if (path.startsWith('/student')) void import('./pages/StudentDashboard');
  else if (path.startsWith('/trainer')) void import('./pages/TrainerDashboard');
  else if (path.startsWith('/admin')) void import('./pages/AdminDashboard');
  else if (path.startsWith('/reviewer')) void import('./pages/ReviewerDashboard');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
