import { useEffect, useState } from 'react'

export function LocaHomePlus({ supabase, user, bookings = [], isAdmin = false }) {
  const [tickets, setTickets] = useState([])
  const [ticketSubject, setTicketSubject] = useState('')
  const [ticketMessage, setTicketMessage] = useState('')
  const [ticketBooking, setTicketBooking] = useState('')
  const [ticketNotice, setTicketNotice] = useState('')
  const [ticketBusy, setTicketBusy] = useState(false)
  const [coupons, setCoupons] = useState([])
  const [couponCode, setCouponCode] = useState('')
  const [couponDiscount, setCouponDiscount] = useState('10')
  const [couponDescription, setCouponDescription] = useState('')
  const [couponNotice, setCouponNotice] = useState('')
  const [open, setOpen] = useState('rewards')
  const [rewardCount, setRewardCount] = useState(0)

  const completed = bookings.filter(b => b.status === 'completed' || (b.status === 'accepted' && b.check_out < new Date().toISOString().slice(0,10)))
  const completedCount = Math.max(rewardCount, completed.length)
  const points = completedCount * 50
  async function loadSupport() {
    if (!user || !supabase) return
    try {
      let query = supabase.from('support_tickets').select('id,subject,message,status,admin_note,created_at,booking_id').order('created_at',{ascending:false}).limit(20)
      if (!isAdmin) query = query.eq('user_id', user.id)
      const { data, error } = await query
      if (error) throw error
      setTickets(data || [])
    } catch (error) {
      setTicketNotice(error?.message || 'Impossible de charger vos demandes au support.')
    }
  }
  async function loadCoupons() {
    if (!supabase) return
    const q = supabase.from('coupons').select('id,code,description,discount_percent,starts_at,ends_at,active').order('created_at',{ascending:false}).limit(30)
    const { data, error } = await q
    if (error) setCouponNotice(error.message)
    else setCoupons(data || [])
  }
  useEffect(() => { loadSupport(); loadCoupons(); if (user && supabase) supabase.from('bookings').select('id,status,check_out').eq('guest_id',user.id).then(({data}) => setRewardCount((data || []).filter(b => b.status === 'completed' || (b.status === 'accepted' && b.check_out < new Date().toISOString().slice(0,10))).length)) }, [user?.id, isAdmin])
  async function submitTicket(e) {
    e.preventDefault()
    if (!user || !supabase || ticketSubject.trim().length < 4 || ticketMessage.trim().length < 10) return
    setTicketBusy(true); setTicketNotice('')
    try {
      const { error } = await supabase.from('support_tickets').insert({ user_id:user.id, booking_id:ticketBooking || null, subject:ticketSubject.trim(), message:ticketMessage.trim() })
      if (error) throw error
      setTicketNotice('Votre demande a été envoyée.')
      setTicketSubject(''); setTicketMessage(''); setTicketBooking('')
      await loadSupport()
    } catch (error) {
      setTicketNotice(error?.message || 'Impossible d’envoyer votre demande. Réessayez.')
    } finally {
      setTicketBusy(false)
    }
  }
  async function updateTicketStatus(id, status) {
    if (!supabase || !isAdmin) return
    try {
      const { error } = await supabase.from('support_tickets').update({ status, updated_at:new Date().toISOString() }).eq('id',id)
      if (error) throw error
      setTicketNotice('Statut du dossier actualisé.')
      await loadSupport()
    } catch (error) {
      setTicketNotice(error?.message || 'Impossible de modifier le statut du dossier.')
    }
  }
  async function createCoupon(e) {
    e.preventDefault()
    const code = couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'')
    const discount = Number(couponDiscount)
    if (!code || discount <= 0 || discount > 100) return
    const { error } = await supabase.from('coupons').insert({ code, description:couponDescription.trim() || null, discount_percent:discount })
    setCouponNotice(error ? error.message : 'Code promotionnel créé.')
    if (!error) { setCouponCode(''); setCouponDescription(''); await loadCoupons() }
  }
  return <section className="platform-tool locahome-plus" id="locahome-plus">
    <div className="platform-tool-head"><div><small>LOCAHOME PLUS</small><h2>Services et avantages</h2><p>Des outils supplémentaires pour voyager, louer et être accompagné.</p></div></div>
    <div className="plus-grid">
      <article className="plus-card"><small>FIDÉLITÉ</small><h3>Mes points LocaHome</h3><strong>{points} points</strong><p>{completedCount} séjour(s) terminé(s) · 50 points par séjour.</p><span>Programme de fidélité indicatif, sans valeur monétaire pour le moment.</span></article>
      <article className="plus-card"><small>OFFRES</small><h3>Codes promotionnels</h3>{coupons.length?coupons.map(c=><div className="coupon-row" key={c.id}><b>{c.code}</b><strong>-{c.discount_percent}%</strong><small>{c.description||'Offre LocaHome'}</small><button className="text-action" onClick={()=>navigator.clipboard?.writeText(c.code)}>Copier</button></div>):<p>Aucune offre active actuellement.</p>}{isAdmin&&<form onSubmit={createCoupon} className="coupon-admin-form"><input value={couponCode} onChange={e=>setCouponCode(e.target.value)} placeholder="CODE10" required/><input type="number" min="1" max="100" value={couponDiscount} onChange={e=>setCouponDiscount(e.target.value)} aria-label="Pourcentage de réduction"/><input value={couponDescription} onChange={e=>setCouponDescription(e.target.value)} placeholder="Description"/><button className="outline">Créer un code</button></form>}{couponNotice&&<span>{couponNotice}</span>}</article>
    </div>
    {user&&<div className="plus-support"><div><small>ASSISTANCE LOCAHOME</small><h3>Ouvrir une demande au support</h3><p>Décrivez votre problème. L’équipe pourra suivre votre dossier.</p></div><form onSubmit={submitTicket}><input required minLength="4" maxLength="160" value={ticketSubject} onChange={e=>setTicketSubject(e.target.value)} placeholder="Objet de la demande"/><select value={ticketBooking} onChange={e=>setTicketBooking(e.target.value)}><option value="">Sans réservation liée</option>{bookings.map(b=><option key={b.id} value={b.id}>{b.listings?.title||'Réservation'} · {b.check_in}</option>)}</select><textarea required minLength="10" maxLength="5000" rows="3" value={ticketMessage} onChange={e=>setTicketMessage(e.target.value)} placeholder="Expliquez votre demande…"/><button className="primary" disabled={ticketBusy}>{ticketBusy?'Envoi…':'Envoyer au support'}</button></form>{ticketNotice&&<p className="detail-note">{ticketNotice}</p>}{tickets.map(t=><article className="ticket-row" key={t.id}><b>{t.subject}</b><span>{t.status==='open'?'Ouvert':t.status==='in_progress'?'En cours':t.status==='resolved'?'Résolu':'Clôturé'}</span><small>{new Date(t.created_at).toLocaleDateString('fr-FR')}</small>{t.admin_note&&<p>{t.admin_note}</p>}{isAdmin&&<select aria-label="Statut du dossier" value={t.status} onChange={e=>updateTicketStatus(t.id,e.target.value)}><option value="open">Ouvert</option><option value="in_progress">En cours</option><option value="resolved">Résolu</option><option value="closed">Clôturé</option></select>}</article>)}</div>}
  </section>
}

export function SharedWishlistPreview({ supabase }) {
  const [ids] = useState(() => typeof window !== 'undefined' ? (new URLSearchParams(window.location.search).get('wishlist') || '').split(',').filter(x=>/^[0-9a-f-]{36}$/i.test(x)).slice(0,30) : [])
  const [rows,setRows]=useState([])
  useEffect(()=>{if(!ids.length||!supabase)return;supabase.from('listings').select('id,title,city,country,price_per_night,price_per_month,currency').in('id',ids).eq('status','published').then(({data})=>setRows(data||[]))},[supabase])
  if(!ids.length)return null
  const closeSharedWishlist = () => { const u = new URL(window.location.href); u.searchParams.delete('wishlist'); window.history.replaceState({},'',u.pathname+u.search+u.hash); window.location.reload() }
  return <div className="backdrop"><section className="dialog listings-dialog"><button className="close" type="button" aria-label="Fermer" onClick={closeSharedWishlist}>×</button><small>SÉLECTION PARTAGÉE</small><h2>Logements partagés avec vous</h2>{rows.length?rows.map(x=><article className="ticket-row" key={x.id}><b>{x.title}</b><span>{x.city}, {x.country}</span><strong>{x.price_per_night||x.price_per_month||'Prix sur demande'} {x.currency||'MAD'}</strong></article>):<p>Chargement des annonces ou sélection indisponible.</p>}<button className="outline wide" onClick={closeSharedWishlist}>Fermer</button></section></div>
}
