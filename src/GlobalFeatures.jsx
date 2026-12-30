import { useEffect, useMemo, useState } from 'react'

export function LocaHomePlus({ supabase, user, listings = [], bookings = [], favorites = [], isAdmin = false }) {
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
  const [fx, setFx] = useState(null)
  const [fxCurrency, setFxCurrency] = useState('EUR')
  const [fxAmount, setFxAmount] = useState('1000')
  const [fxError, setFxError] = useState('')
  const [nearbyListing, setNearbyListing] = useState('')
  const [nearby, setNearby] = useState([])
  const [nearbyBusy, setNearbyBusy] = useState(false)
  const [nearbyError, setNearbyError] = useState('')
  const [open, setOpen] = useState('rewards')
  const [rewardCount, setRewardCount] = useState(0)

  const completed = bookings.filter(b => b.status === 'completed' || (b.status === 'accepted' && b.check_out < new Date().toISOString().slice(0,10)))
  const completedCount = Math.max(rewardCount, completed.length)
  const points = completedCount * 50
  const suggested = useMemo(() => listings.map(item => {
    const same = listings.filter(x => x.id !== item.id && x.city?.toLowerCase() === item.city?.toLowerCase() && (x.currency || 'MAD') === (item.currency || 'MAD'))
      .map(x => Number(x.price_per_night || x.price_per_month || 0)).filter(x => x > 0).sort((a,b) => a-b)
    const median = same.length ? same[Math.floor(same.length / 2)] : 0
    return { id: item.id, title: item.title, city: item.city, currency: item.currency || 'MAD', price: Number(item.price_per_night || item.price_per_month || 0), median, unit: item.price_per_night ? 'nuit' : 'mois' }
  }), [listings])

  async function loadSupport() {
    if (!user || !supabase) return
    const { data, error } = await supabase.from('support_tickets').select('id,subject,message,status,admin_note,created_at,booking_id').order('created_at',{ascending:false}).limit(20)
    if (error) setTicketNotice(error.message)
    else setTickets(data || [])
  }
  async function loadCoupons() {
    if (!supabase) return
    const q = supabase.from('coupons').select('id,code,description,discount_percent,starts_at,ends_at,active').order('created_at',{ascending:false}).limit(30)
    const { data, error } = await q
    if (error) setCouponNotice(error.message)
    else setCoupons(data || [])
  }
  useEffect(() => { loadSupport(); loadCoupons(); if (user && supabase) supabase.from('bookings').select('id,status,check_out').eq('guest_id',user.id).then(({data}) => setRewardCount((data || []).filter(b => b.status === 'completed' || (b.status === 'accepted' && b.check_out < new Date().toISOString().slice(0,10))).length)) }, [user?.id, isAdmin])
  useEffect(() => {
    let live = true
    fetch('https://open.er-api.com/v6/latest/MAD').then(r => { if (!r.ok) throw new Error('Taux indisponibles'); return r.json() })
      .then(d => { if (live && d.result === 'success') setFx(d) })
      .catch(() => { if (live) setFxError('Conversion temporairement indisponible. Réessayez plus tard.') })
    return () => { live = false }
  }, [])

  async function submitTicket(e) {
    e.preventDefault()
    if (!user || ticketSubject.trim().length < 4 || ticketMessage.trim().length < 10) return
    setTicketBusy(true); setTicketNotice('')
    const { error } = await supabase.from('support_tickets').insert({ user_id:user.id, booking_id:ticketBooking || null, subject:ticketSubject.trim(), message:ticketMessage.trim() })
    setTicketBusy(false)
    if (error) setTicketNotice(error.message)
    else { setTicketNotice('Votre demande a été envoyée.'); setTicketSubject(''); setTicketMessage(''); setTicketBooking(''); await loadSupport() }
  }
  async function updateTicketStatus(id, status) { const { error } = await supabase.from('support_tickets').update({ status, updated_at:new Date().toISOString() }).eq('id',id); setTicketNotice(error ? error.message : 'Statut du dossier actualisé.'); if (!error) await loadSupport() }
  async function createCoupon(e) {
    e.preventDefault()
    const code = couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'')
    const discount = Number(couponDiscount)
    if (!code || discount <= 0 || discount > 100) return
    const { error } = await supabase.from('coupons').insert({ code, description:couponDescription.trim() || null, discount_percent:discount })
    setCouponNotice(error ? error.message : 'Code promotionnel créé.')
    if (!error) { setCouponCode(''); setCouponDescription(''); await loadCoupons() }
  }
  async function exploreNearby(e) {
    e.preventDefault()
    const item = listings.find(x => x.id === nearbyListing)
    if (!item || !Number.isFinite(Number(item.latitude)) || !Number.isFinite(Number(item.longitude))) { setNearbyError('Cette annonce ne possède pas de coordonnées GPS.'); return }
    setNearbyBusy(true); setNearbyError(''); setNearby([])
    const lat=Number(item.latitude), lon=Number(item.longitude)
    const query='[out:json][timeout:15];(node(around:1200,'+lat+','+lon+')["amenity"];node(around:1200,'+lat+','+lon+')["shop"];node(around:1200,'+lat+','+lon+')["tourism"];);out center 20;'
    try {
      const response=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'text/plain'},body:query})
      if(!response.ok) throw new Error('Carte indisponible')
      const data=await response.json()
      setNearby((data.elements||[]).map(x=>({id:x.id,name:x.tags?.name||x.tags?.amenity||x.tags?.shop||x.tags?.tourism||'Lieu à proximité',type:x.tags?.amenity||x.tags?.shop||x.tags?.tourism||'Lieu',lat:x.lat,lon:x.lon})).slice(0,15))
      if(!(data.elements||[]).length) setNearbyError('Aucun lieu trouvé dans les environs.')
    } catch { setNearbyError('Le guide de quartier est momentanément indisponible.') }
    finally { setNearbyBusy(false) }
  }
  async function shareFavorites() {
    const ids = favorites.slice(0,30)
    if (!ids.length) return
    const url = window.location.origin + '/?wishlist=' + encodeURIComponent(ids.join(','))
    try { if (navigator.share) await navigator.share({title:'Ma sélection LocaHome',url}); else { await navigator.clipboard.writeText(url); setTicketNotice('Lien de votre sélection copié.') } }
    catch { try { await navigator.clipboard.writeText(url); setTicketNotice('Lien copié.') } catch { setTicketNotice(url) } }
  }
  const converted = fx && fx.rates?.[fxCurrency] ? Number(fxAmount || 0) * fx.rates[fxCurrency] : null
  return <section className="platform-tool locahome-plus" id="locahome-plus">
    <div className="platform-tool-head"><div><small>LOCAHOME PLUS</small><h2>Services et avantages</h2><p>Des outils supplémentaires pour voyager, louer et être accompagné.</p></div></div>
    <div className="plus-grid">
      <article className="plus-card"><small>FIDÉLITÉ</small><h3>Mes points LocaHome</h3><strong>{points} points</strong><p>{completedCount} séjour(s) terminé(s) · 50 points par séjour.</p><span>Programme de fidélité indicatif, sans valeur monétaire pour le moment.</span></article>
      <article className="plus-card"><small>CONVERSION</small><h3>Convertisseur de devises</h3><input type="number" min="0" value={fxAmount} onChange={e=>setFxAmount(e.target.value)} aria-label="Montant en dirhams"/><select value={fxCurrency} onChange={e=>setFxCurrency(e.target.value)}><option value="EUR">EUR · Euro</option><option value="USD">USD · Dollar</option><option value="GBP">GBP · Livre</option><option value="CAD">CAD · Dollar canadien</option><option value="AED">AED · Dirham EAU</option></select><b>{converted===null?'—':converted.toLocaleString('fr-FR',{maximumFractionDigits:2})+' '+fxCurrency}</b><span>{fx?.time_last_update_utc ? 'Taux indicatif · '+fx.time_last_update_utc : fxError || 'Chargement des taux…'}</span></article>
      <article className="plus-card"><small>SÉLECTION</small><h3>Partager mes favoris</h3><p>Envoyez votre sélection de logements à vos proches.</p><button className="outline" disabled={!favorites.length} onClick={shareFavorites}>Partager {favorites.length} favori(s)</button><span>Le lien contient uniquement les identifiants des annonces sélectionnées.</span></article>
      <article className="plus-card"><small>PRIX INTELLIGENT</small><h3>Repère de prix par ville</h3><p>Comparaison indicative avec les annonces publiées dans la même ville et la même devise.</p><div className="price-suggestion-list">{suggested.slice(0,5).map(x=><div key={x.id}><span>{x.title} · {x.city}</span><b>{x.median ? x.median.toLocaleString('fr-FR')+' '+x.currency+' / '+x.unit : 'Données insuffisantes'}</b></div>)}</div></article>
      <article className="plus-card"><small>QUARTIER</small><h3>À proximité du logement</h3><form onSubmit={exploreNearby}><select value={nearbyListing} onChange={e=>setNearbyListing(e.target.value)}><option value="">Choisir une annonce géolocalisée</option>{listings.filter(x=>x.latitude!=null&&x.longitude!=null).map(x=><option key={x.id} value={x.id}>{x.title} · {x.city}</option>)}</select><button className="outline" disabled={nearbyBusy||!nearbyListing}>{nearbyBusy?'Recherche…':'Explorer le quartier'}</button></form>{nearbyError&&<p>{nearbyError}</p>}{nearby.map(x=><div className="nearby-row" key={x.id}><span>{x.name}</span><small>{x.type}</small><a href={'https://www.openstreetmap.org/?mlat='+x.lat+'&mlon='+x.lon+'#map=17/'+x.lat+'/'+x.lon} target="_blank" rel="noreferrer">Carte</a></div>)}</article>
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
