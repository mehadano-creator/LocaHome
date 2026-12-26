import { useEffect, useState } from 'react'

export function SavedSearches({ supabase, user, destination, searchDates, searchGuests, category, onApply }) {
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)

  async function load() {
    if (!supabase || !user) return
    const { data, error } = await supabase.from('saved_searches')
      .select('id,label,destination,start_date,end_date,guests,category,created_at')
      .order('created_at', { ascending: false }).limit(20)
    if (error) setMessage(error.message)
    else setRows(data || [])
  }
  useEffect(() => { load() }, [user?.id])

  async function save() {
    if (!user) return
    setBusy(true); setMessage('')
    const label = destination.trim() || 'Ma recherche'
    const { error } = await supabase.from('saved_searches').insert({
      user_id: user.id, label, destination: destination.trim(),
      start_date: searchDates.start || null, end_date: searchDates.end || null,
      guests: Number(searchGuests) || 1, category
    })
    setBusy(false)
    setMessage(error ? error.message : 'Recherche enregistrée.')
    if (!error) { setOpen(true); await load() }
  }

  async function remove(id) {
    const { error } = await supabase.from('saved_searches').delete().eq('id', id)
    if (error) setMessage(error.message)
    else setRows(v => v.filter(x => x.id !== id))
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
    if (!supabase || !user) return
    const { data, error } = await supabase.from('booking_disputes')
      .select('id,booking_id,opened_by,against_user_id,reason,details,status,created_at')
      .order('created_at', { ascending: false }).limit(30)
    if (error) setMessage(error.message)
    else setRows(data || [])
  }
  useEffect(() => { load() }, [user?.id])

  async function submit(e) {
    e.preventDefault()
    if (!selected || details.trim().length < 10) return
    const against = selected.guest_id === user.id ? selected.host_id : selected.guest_id
    setBusy(true); setMessage('')
    const { error } = await supabase.from('booking_disputes').insert({
      booking_id: selected.id, opened_by: user.id, against_user_id: against,
      reason, details: details.trim()
    })
    setBusy(false)
    if (error) setMessage(error.code === '23505' ? 'Un dossier est déjà ouvert pour cette réservation.' : error.message)
    else { setMessage('Votre dossier a été transmis à l’équipe LocaHome.'); setSelected(null); setDetails(''); await load() }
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
  </section>
}
