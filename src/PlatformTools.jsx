import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

export function SavedSearches({ supabase, user, destination, searchDates, searchGuests, category, onApply }) {
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)

  async function load() {
    if (!supabase || !user) { setRows([]); return }
    try {
      const { data, error } = await supabase.from('saved_searches')
        .select('id,label,destination,start_date,end_date,guests,category,created_at')
        .order('created_at', { ascending: false }).limit(20)
      if (error) throw error
      setRows(data || [])
    } catch (error) {
      setMessage(error?.message || 'Impossible de charger vos recherches enregistrées.')
    }
  }
  useEffect(() => { load() }, [user?.id])

  async function save() {
    if (!user || !supabase || busy) return
    if (searchDates.start && searchDates.end && searchDates.end <= searchDates.start) {
      setMessage('La date de départ doit être postérieure à la date d’arrivée.')
      return
    }
    setBusy(true); setMessage('')
    try {
      const label = destination.trim() || 'Ma recherche'
      const { error } = await supabase.from('saved_searches').insert({
        user_id: user.id, label, destination: destination.trim(),
        start_date: searchDates.start || null, end_date: searchDates.end || null,
        guests: Number(searchGuests) || 1, category
      })
      if (error) throw error
      setMessage('Recherche enregistrée.')
      setOpen(true)
      await load()
    } catch (error) {
      setMessage(error?.message || 'Impossible d’enregistrer cette recherche. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    if (!supabase || !user) return
    try {
      const { error } = await supabase.from('saved_searches').delete().eq('id', id)
      if (error) throw error
      setRows(v => v.filter(x => x.id !== id))
      setMessage('Recherche supprimée.')
    } catch (error) {
      setMessage(error?.message || 'Impossible de supprimer cette recherche.')
    }
  }

  if (!user) return null
  return <section className="platform-tool saved-search-tool">
    <div className="platform-tool-head"><div><small>VOS RECHERCHES</small><h3>Retrouvez vos recherches</h3><p>Enregistrez une destination et vos dates pour les retrouver en un clic.</p></div>
      <button className="outline" disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : '＋ Enregistrer cette recherche'}</button>
    </div>
    {message && <p className="detail-note" role="status">{message}</p>}
    <button className="text-action" onClick={() => setOpen(v => !v)}>{open ? 'Masquer' : 'Afficher'} mes recherches ({rows.length})</button>
    {open && <div className="saved-search-list">{rows.length ? rows.map(row => <article key={row.id}>
      <div><b>{row.label || 'Ma recherche'}</b><small>{[row.start_date, row.end_date].filter(Boolean).join(' → ') || 'Dates flexibles'} · {row.guests} voyageur(s) · {row.category}</small></div>
      <button className="outline" onClick={() => onApply(row)}>Appliquer</button>
      <button className="text-action" aria-label="Supprimer la recherche" onClick={() => remove(row.id)}>×</button>
    </article>) : <p className="detail-note">Aucune recherche enregistrée.</p>}</div>}
  </section>
}

export function BookingDisputes({ supabase, user, bookings }) {
  const [rows, setRows] = useState([])
  const [selected, setSelected] = useState(null)
  const [reason, setReason] = useState('Logement non conforme')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function load() {
    if (!supabase || !user) { setRows([]); return }
    try {
      const { data, error } = await supabase.from('booking_disputes')
        .select('id,booking_id,opened_by,against_user_id,reason,details,status,created_at')
        .order('created_at', { ascending: false }).limit(30)
      if (error) throw error
      setRows(data || [])
    } catch (error) {
      setMessage(error?.message || 'Impossible de charger les dossiers de résolution.')
    }
  }
  useEffect(() => { load() }, [user?.id])

  async function submit(e) {
    e.preventDefault()
    if (!selected || !user || !supabase || busy || details.trim().length < 10) return
    const against = selected.guest_id === user.id ? selected.host_id : selected.guest_id
    setBusy(true); setMessage('')
    try {
      const { error } = await supabase.from('booking_disputes').insert({
        booking_id: selected.id, opened_by: user.id, against_user_id: against,
        reason, details: details.trim()
      })
      if (error) throw error
      setMessage('Votre dossier a été transmis à l’équipe LocaHome.')
      setSelected(null); setDetails('')
      await load()
    } catch (error) {
      setMessage(error?.code === '23505' ? 'Un dossier est déjà ouvert pour cette réservation.' : error?.message || 'Impossible d’envoyer le dossier. Réessayez.')
    } finally {
      setBusy(false)
    }
  }

  const eligible = (bookings || []).filter(b => ['accepted', 'completed'].includes(b.status) && (b.guest_id === user?.id || b.host_id === user?.id))
  const statusLabel = { open: 'Ouvert', under_review: 'En cours d’examen', resolved: 'Résolu', closed: 'Clôturé' }
  return <section className="platform-tool dispute-tool">
    <div className="platform-tool-head"><div><small>ASSISTANCE & PROTECTION</small><h3>Centre de résolution</h3><p>Ouvrez un dossier lié à une réservation confirmée et suivez son traitement.</p></div></div>
    {message && <p className="detail-note" role="status">{message}</p>}
    {rows.length > 0 && <div className="saved-search-list">{rows.map(row => <article key={row.id}><div><b>{row.reason}</b><small>Réservation {row.booking_id.slice(0, 8)} · {statusLabel[row.status] || row.status}</small></div></article>)}</div>}
    {selected ? <form onSubmit={submit} className="dispute-form">
      <b>Réservation {selected.id.slice(0, 8)}</b>
      <label>Motif<select value={reason} onChange={e => setReason(e.target.value)}><option>Logement non conforme</option><option>Problème de sécurité</option><option>Annulation ou remboursement</option><option>Comportement inapproprié</option><option>Autre problème</option></select></label>
      <label>Expliquez le problème<textarea required minLength={10} maxLength={5000} rows={4} value={details} onChange={e => setDetails(e.target.value)} placeholder="Décrivez les faits et les démarches déjà effectuées…"/></label>
      <div className="booking-actions"><button className="primary" disabled={busy || details.trim().length < 10}>{busy ? 'Envoi…' : 'Envoyer le dossier'}</button><button type="button" className="outline" onClick={() => setSelected(null)}>Annuler</button></div>
    </form> : <div className="dispute-bookings">{eligible.map(b => <article key={b.id}><span>{b.listings?.title || 'Logement'} · {b.check_in} → {b.check_out}</span><button className="outline" disabled={rows.some(r => r.booking_id === b.id && ['open','under_review'].includes(r.status))} onClick={() => setSelected(b)}>{rows.some(r => r.booking_id === b.id && ['open','under_review'].includes(r.status)) ? 'Dossier ouvert' : 'Signaler un problème'}</button></article>)}</div>}
    {!eligible.length && <p className="detail-note">Les dossiers peuvent être ouverts après confirmation de la réservation.</p>}
    <SupportTicketCenter supabase={supabase} user={user} bookings={bookings}/>
  </section>
}

function SupportTicketCenter({ supabase, user, bookings = [] }) {
  const [rows,setRows]=useState([])
  const [subject,setSubject]=useState('')
  const [message,setMessage]=useState('')
  const [bookingId,setBookingId]=useState('')
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    let active=true
    if (!supabase || !user) { setRows([]); return () => { active=false } }
    supabase.from('support_tickets').select('id,subject,message,status,booking_id,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(20).then(({data,error})=>{
      if(!active)return
      if(error)setNotice(error.message);else setRows(data||[])
    }).catch(error=>{if(active)setNotice(error?.message||'Impossible de charger vos réclamations.')})
    return()=>{active=false}
  },[supabase,user?.id])
  async function submit(e){
    e.preventDefault()
    if(!user||!supabase||subject.trim().length<4||message.trim().length<10)return
    setBusy(true);setNotice('')
    try{
      const {data,error}=await supabase.from('support_tickets').insert({user_id:user.id,booking_id:bookingId||null,subject:subject.trim(),message:message.trim()}).select('id,subject,message,status,booking_id,created_at').single()
      if(error)throw error
      setRows(v=>[data,...v]);setSubject('');setMessage('');setBookingId('')
      setNotice('Votre réclamation a été transmise au support LocaHome.')
    }catch(error){
      setNotice(error?.message||'Impossible d’envoyer votre réclamation. Réessayez.')
    }finally{setBusy(false)}
  }
  const labels={open:'Ouvert',in_progress:'En cours',resolved:'Résolu',closed:'Clôturé'}
  return <div className="lh-support-center"><div className="platform-tool-head"><div><small>SUPPORT LOCAHOME</small><h3>Réclamations et assistance</h3><p>Créez une demande et suivez son statut depuis votre espace.</p></div></div><form className="dispute-form" onSubmit={submit}><label>Sujet<input required minLength={4} maxLength={160} value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Ex. Problème avec ma réservation"/></label><label>Réservation liée (facultatif)<select value={bookingId} onChange={e=>setBookingId(e.target.value)}><option value="">Aucune réservation</option>{bookings.filter(b=>b.guest_id===user.id||b.host_id===user.id).map(b=><option key={b.id} value={b.id}>{b.listings?.title||'Logement'} · {b.check_in}</option>)}</select></label><label>Message<textarea required minLength={10} maxLength={5000} rows={3} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Décrivez votre demande (10 caractères minimum)…"/></label><button className="primary" disabled={busy||subject.trim().length<4||message.trim().length<10}>{busy?'Envoi…':'Envoyer ma réclamation'}</button></form>{notice&&<p className="detail-note" role="status">{notice}</p>}<h4>Mes demandes</h4>{rows.length?rows.map(row=><article className="lh-support-row" key={row.id}><div><b>{row.subject}</b><small>{new Date(row.created_at).toLocaleDateString('fr-FR')} · {labels[row.status]||row.status}</small><p>{row.message}</p></div></article>):<p className="detail-note">Aucune réclamation pour le moment.</p>}</div>
}

export function BookingPass({ booking }) {
  const [open, setOpen] = useState(false)
  const url = typeof window !== 'undefined' ? window.location.origin + '/?booking=' + encodeURIComponent(booking.id) : ''
  return <div className="booking-pass">
    <button className="outline" onClick={() => setOpen(v => !v)}>{open ? 'Masquer le QR' : 'Afficher mon QR d’arrivée'}</button>
    {open && <div className="booking-qr">
      <QRCodeSVG value={url} size={176} level="M" includeMargin/>
      <b>Pass de réservation LocaHome</b>
      <small>Référence : {booking.id.slice(0, 8).toUpperCase()}</small>
      <p>Présentez ce code à l’hôte. La vérification complète nécessite une connexion au compte participant.</p>
    </div>}
  </div>
}

export function BookingQrGate({ supabase, user, onLogin }) {
  const [bookingId] = useState(() => typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('booking') : null)
  const [booking, setBooking] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!bookingId || !user || !supabase) return
    let active = true
    setLoading(true)
    supabase.from('bookings').select('id,guest_id,host_id,check_in,check_out,guests,status,listings(title,city)')
      .eq('id', bookingId).maybeSingle().then(({data,error}) => {
        if (!active) return
        setBooking(data || null)
        setError(error?.message || (!data ? 'Cette référence est introuvable ou vous n’êtes pas autorisé à la consulter.' : ''))
        setLoading(false)
      })
    return () => { active = false }
  }, [bookingId, user?.id, supabase])
  if (!bookingId) return null
  return <div className="backdrop qr-gate-backdrop"><section className="dialog qr-gate">
    <button className="close" type="button" aria-label="Fermer" onClick={() => { if (typeof window !== 'undefined') { const url = new URL(window.location.href); url.searchParams.delete('booking'); window.history.replaceState({}, '', url.pathname + url.search + url.hash) } window.location.reload() }}>×</button>
    <small>CONTRÔLE DE RÉSERVATION</small><h2>Pass d’arrivée LocaHome</h2>
    {!user ? <><p>Connectez-vous avec le compte du voyageur ou de l’hôte pour vérifier cette réservation.</p><button className="primary wide" onClick={onLogin}>Se connecter pour vérifier</button></> :
      loading ? <p>Vérification sécurisée…</p> : booking ? <><b>{booking.listings?.title || 'Logement LocaHome'}</b><p>{booking.listings?.city || ''} · {booking.check_in} → {booking.check_out}</p><p>{booking.guests} voyageur(s) · {booking.status === 'accepted' ? 'Réservation confirmée' : booking.status}</p><div className="message">Réservation authentifiée pour un participant connecté.</div></> : <div className="message error">{error || 'Réservation non accessible.'}</div>}
    <button className="outline wide" onClick={() => { if (typeof window !== 'undefined') { const url = new URL(window.location.href); url.searchParams.delete('booking'); window.history.replaceState({}, '', url.pathname + url.search + url.hash) } window.location.reload() }}>Fermer</button>
  </section></div>
}
