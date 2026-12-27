import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import PwaInstallPrompt from './PwaInstallPrompt.jsx'
import './styles.css'
import './dashboard.css'
import './locahome-theme.css'
createRoot(document.getElementById('root')).render(<React.StrictMode><><App /><PwaInstallPrompt /></></React.StrictMode>)