import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './preview.css'
import Runtime from './Runtime'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Runtime />
  </StrictMode>,
)
