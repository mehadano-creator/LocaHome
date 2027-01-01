import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import PwaInstallPrompt from './PwaInstallPrompt.jsx'
import './styles.css'
import './dashboard.css'
import './locahome-theme.css'
import './locahome-brand-system.css'
import './locahome-finish.css'
import './locahome-pages-polish.css'
import './locahome-visual-refresh.css'
import './locahome-color-unification.css'

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error, info) {
    console.error('LocaHome render error:', error, info)
  }
  render() {
    if (this.state.error) {
      return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,background:'#fff',color:'#111',fontFamily:'Inter, sans-serif'}}>
        <section style={{width:'min(100%,680px)',padding:24,border:'1px solid #ddd',borderRadius:16}}>
          <h1 style={{fontSize:22,margin:'0 0 12px'}}>LocaHome rencontre un problème</h1>
          <p style={{color:'#717171'}}>Une erreur empêche l’application de s’afficher. Vos données ne sont pas supprimées.</p>
          <p role="status" style={{color:'#717171',fontSize:13}}>Réessayez de charger la page. Si le problème persiste, contactez l’assistance LocaHome en indiquant l’heure de l’incident.</p>
          <button onClick={() => window.location.reload()} style={{background:'#7C3AED',color:'#fff',border:0,borderRadius:10,padding:'12px 18px',fontWeight:600}}>Recharger LocaHome</button>
        </section>
      </main>
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <><App /><PwaInstallPrompt /></>
    </AppErrorBoundary>
  </React.StrictMode>
)
