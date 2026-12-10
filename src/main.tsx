import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/styles.css'

const element = document.getElementById('root')
if (!element) throw new Error('Missing application root')

createRoot(element).render(<StrictMode><App /></StrictMode>)
