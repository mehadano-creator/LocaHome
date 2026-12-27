import { useEffect, useMemo, useRef, useState } from 'react'

const money = (value, currency='MAD') => `${Number(value||0).toLocaleString('fr-FR')} ${currency}`
const nightPrice = item => Number(item.price_per_night || item.price_per_month || 0)
const priceUnit = item => item.price_per_night ? ' / nuit' : ' / mois'

function SuperhostBadge({ average, reviews, completed }) {
  const earned = Number(average) >= 4.8 && reviews >= 10 && completed >= 5
  return <span className={earned ? 'lh-superhost earned' : 'lh-superhost'}>{earned ? '✦ Superhost LocaHome' : 'Hôte en progression'}</span>
}

function CityExplorer({ listings, onChoose, onSelectListing }) {
  const [activeCity,setActiveCity]=useState('')
  const cities = useMemo(() => {
    const grouped = new Map()
    listings.filter(x => x.status === 'published' && x.city).forEach(x => {
      const key = x.city.trim()
      if (!grouped.has(key)) grouped.set(key, { city:key, country:x.country || 'Maroc', count:0, min:Infinity, image:x.imageUrl })
      const row = grouped.get(key); row.count += 1
      const p = nightPrice(x); if (p > 0) row.min = Math.min(row.min,p)
      if (!row.image && x.imageUrl) row.image = x.imageUrl
    })
    return [...grouped.values()].sort((a,b)=>b.count-a.count).slice(0,8)
  }, [listings])
  useEffect(()=>{const syncCity=()=>{const slug=window.location.pathname.match(/^\/villes\/([^/]+)\/?$/)?.[1];if(!slug)return;const city=cities.find(x=>x.city.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')===slug);if(city){setActiveCity(city.city);onChoose(city.city)}};syncCity();window.addEventListener('popstate',syncCity);return()=>window.removeEventListener('popstate',syncCity)},[cities])
  if (!cities.length) return null
  return <section className="lh-feature-section"><div className="lh-section-heading"><small>EXPLOREZ LE MAROC</small><h2>Destinations populaires</h2><p>Découvrez les logements disponibles par ville.</p></div><div className="lh-city-grid">{cities.map(city=><button key={city.city} className="lh-city-card" onClick={()=>{setActiveCity(city.city);const slug=city.city.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');window.history.pushState({locahomeCity:city.city},'', '/villes/'+slug+'/');document.title='Location à '+city.city+' | LocaHome';const meta=document.querySelector('meta[name="description"]');if(meta)meta.content='Découvrez les logements à louer à '+city.city+' avec LocaHome.';onChoose(city.city)}} style={{backgroundImage:city.image?'linear-gradient(0deg,rgba(9,20,32,.78),rgba(9,20,32,.05)),url('+city.image+')':undefined}}><b>{city.city}</b><span>{city.count} logement(s) · {city.min<Infinity?'Dès '+money(city.min):'Prix sur demande'}</span></button>)}</div>{activeCity&&<div className="lh-city-landing"><div><small>GUIDE DE DESTINATION</small><h3>{activeCity}</h3><p>{listings.filter(x=>x.status==='published'&&x.city?.toLowerCase()===activeCity.toLowerCase()).length} logements disponibles à explorer dans cette destination.</p></div><div className="lh-city-stays">{listings.filter(x=>x.status==='published'&&x.city?.toLowerCase()===activeCity.toLowerCase()).slice(0,4).map(x=><button key={x.id} onClick={()=>onSelectListing(x)}><b>{x.title}</b><span>{money(nightPrice(x),x.currency)}{priceUnit(x)}</span></button>)}</div><button className="outline" onClick={()=>{setActiveCity('');window.history.pushState({},'', '/');document.title='LocaHome — Contrôlez votre séjour';const meta=document.querySelector('meta[name="description"]');if(meta)meta.content='LocaHome — trouvez votre prochain logement partout dans le monde.'}}>Fermer le guide</button></div>}</section>
}

function PriceMap({ listings, onSelect, language='fr' }) {
  const [zoom,setZoom]=useState(5)
  const [mapSize,setMapSize]=useState({width:700,height:410})
  const mapRef=useRef(null)
  useEffect(()=>{
    const node=mapRef.current
    if(!node)return
    const update=()=>{const rect=node.getBoundingClientRect();if(rect.width>0)setMapSize({width:rect.width,height:Math.max(300,Math.min(460,rect.width*.58))})}
    update()
    const observer=new ResizeObserver(update)
    observer.observe(node)
    return()=>observer.disconnect()
  },[])
  const center={lat:29.5,lon:-8.0}
  const world=(lat,lon,z)=>{
    const scale=256*Math.pow(2,z),sin=Math.sin(lat*Math.PI/180)
    return {x:(lon+180)/360*scale,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale}
  }
  const centerWorld=world(center.lat,center.lon,zoom)
  const width=mapSize.width,height=mapSize.height
  const tileLeft=Math.floor((centerWorld.x-width/2)/256),tileTop=Math.floor((centerWorld.y-height/2)/256)
  const tileRight=Math.floor((centerWorld.x+width/2)/256),tileBottom=Math.floor((centerWorld.y+height/2)/256)
  const tiles=[]
  for(let x=tileLeft;x<=tileRight;x++)for(let y=tileTop;y<=tileBottom;y++){
    const n=Math.pow(2,zoom)
    if(y<0||y>=n)continue
    const wrapped=((x%n)+n)%n
    tiles.push({key:zoom+'-'+wrapped+'-'+y,x:(x*256-centerWorld.x+width/2),y:(y*256-centerWorld.y+height/2),url:'https://tile.openstreetmap.org/'+zoom+'/'+wrapped+'/'+y+'.png'})
  }
  const located=listings.filter(x=>x.status==='published'&&Number.isFinite(Number(x.latitude))&&Number.isFinite(Number(x.longitude))&&x.latitude!==null&&x.longitude!==null)
  const pinRows=located.map(item=>{const p=world(Number(item.latitude),Number(item.longitude),zoom);return {...item,left:width/2+p.x-centerWorld.x,top:height/2+p.y-centerWorld.y}}).filter(x=>x.left>=-12&&x.left<=width+12&&x.top>=-12&&x.top<=height+12)
  const copy={
    fr:{eyebrow:'CARTE INTERACTIVE DU MAROC',title:'Explorez les logements sur la carte',desc:n=>n+' logement(s) géolocalisé(s). Le Maroc et le Sahara sont présentés dans une seule vue.',zoomIn:'Agrandir',zoomOut:'Réduire',empty:'Aucune annonce géolocalisée pour le moment.',price:'Voir le logement',attribution:'© OpenStreetMap'},
    ar:{eyebrow:'خريطة المغرب التفاعلية',title:'اكتشف السكن على الخريطة',desc:n=>n+' إعلاناً محدد الموقع. المغرب والصحراء في خريطة موحدة.',zoomIn:'تكبير',zoomOut:'تصغير',empty:'لا توجد إعلانات محددة الموقع حالياً.',price:'عرض السكن',attribution:'© OpenStreetMap'},
    en:{eyebrow:'INTERACTIVE MOROCCO MAP',title:'Explore rentals on the map',desc:n=>n+' geolocated listing(s). Morocco and the Sahara appear in one unified view.',zoomIn:'Zoom in',zoomOut:'Zoom out',empty:'No geolocated listings yet.',price:'View listing',attribution:'© OpenStreetMap'},
    es:{eyebrow:'MAPA INTERACTIVO DE MARRUECOS',title:'Explora alojamientos en el mapa',desc:n=>n+' alojamiento(s) geolocalizado(s). Marruecos y el Sáhara en una sola vista.',zoomIn:'Acercar',zoomOut:'Alejar',empty:'Aún no hay alojamientos geolocalizados.',price:'Ver alojamiento',attribution:'© OpenStreetMap'},
    de:{eyebrow:'INTERAKTIVE MAROKKO-KARTE',title:'Unterkünfte auf der Karte entdecken',desc:n=>n+' geolokalisierte Unterkunft/Unterkünfte. Marokko und Sahara in einer Ansicht.',zoomIn:'Vergrößern',zoomOut:'Verkleinern',empty:'Noch keine geolokalisierten Unterkünfte.',price:'Unterkunft ansehen',attribution:'© OpenStreetMap'},
    it:{eyebrow:'MAPPA INTERATTIVA DEL MAROCCO',title:'Esplora gli alloggi sulla mappa',desc:n=>n+' alloggi geolocalizzati. Marocco e Sahara in un’unica vista.',zoomIn:'Ingrandisci',zoomOut:'Riduci',empty:'Nessun alloggio geolocalizzato.',price:'Vedi alloggio',attribution:'© OpenStreetMap'}
  }[language]||null
  const t=copy||{
    eyebrow:'CARTE INTERACTIVE DU MAROC',title:'Explorez les logements sur la carte',desc:n=>n+' logement(s) géolocalisé(s).',zoomIn:'Agrandir',zoomOut:'Réduire',empty:'Aucune annonce géolocalisée pour le moment.',price:'Voir le logement',attribution:'© OpenStreetMap'
  }
  return <section className="lh-feature-section"><div className="lh-section-heading"><small>{t.eyebrow}</small><h2>{t.title}</h2><p>{t.desc(located.length)}</p></div>{!located.length?<p className="lh-map-empty">{t.empty}</p>:<div className="lh-map-layout"><div className="lh-map-canvas" ref={mapRef} style={{height:mapSize.height}}><div className="lh-map-tiles">{tiles.map(tile=><img key={tile.key} alt="" draggable="false" src={tile.url} style={{left:tile.x,top:tile.y}} onError={e=>{e.currentTarget.style.opacity='.2'}}/>)}</div><div className="lh-map-pins">{pinRows.map(x=><button key={x.id} title={x.title+' · '+money(nightPrice(x),x.currency)} aria-label={t.price+': '+x.title} className="lh-map-pin" style={{left:x.left,top:x.top}} onClick={()=>onSelect(x)}><span>{money(nightPrice(x),x.currency)}</span></button>)}</div><div className="lh-map-zoom"><button onClick={()=>setZoom(z=>Math.min(8,z+1))} aria-label={t.zoomIn}>+</button><button onClick={()=>setZoom(z=>Math.max(4,z-1))} aria-label={t.zoomOut}>−</button></div><small className="lh-map-attribution">{t.attribution}</small></div><div className="lh-map-prices">{located.slice(0,20).map(x=><article key={x.id}><button className="lh-map-listing-select" onClick={()=>onSelect(x)}><b>{money(nightPrice(x),x.currency)}{priceUnit(x)}</b><span>{x.title} · {x.city}</span></button></article>)}</div></div>}</section>
}

function PriceAlert({ supabase, user, listing }) {
  const [target,setTarget]=useState(String(Math.max(1,Math.floor(nightPrice(listing)*.9))))
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  if (!user || !nightPrice(listing)) return null
  async function save() {
    const amount=Number(target)
    if (!Number.isFinite(amount)||amount<=0||amount>=nightPrice(listing)) { setStatus('Choisissez un prix inférieur au prix actuel.'); return }
    setBusy(true);setStatus('')
    const {error}=await supabase.from('price_alerts').upsert({user_id:user.id,listing_id:listing.id,target_price:amount,currency:listing.currency||'MAD',active:true},{onConflict:'user_id,listing_id'})
    setBusy(false);setStatus(error?error.message:'Alerte enregistrée. Nous suivrons votre prix cible.')
  }
  return <div className="lh-alert-box"><label>Me prévenir si le prix passe sous <input type="number" min="1" value={target} onChange={e=>setTarget(e.target.value)}/> {listing.currency||'MAD'}</label><button className="secondary" disabled={busy} onClick={save}>{busy?'Enregistrement…':'Créer une alerte prix'}</button>{status&&<small>{status}</small>}</div>
}

function HostGrowthDashboard({ supabase, user, listings }) {
  const [rows,setRows]=useState([])
  const [bookings,setBookings]=useState([])
  const [reviews,setReviews]=useState([])
  const [offers,setOffers]=useState([])
  const [loading,setLoading]=useState(false)
  const [offerForm,setOfferForm]=useState({listing_id:'',title:'Offre saisonnière',discount_percent:'10',starts_on:'',ends_on:''})
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{let active=true; if(!user)return; (async()=>{setLoading(true);const [l,b]=await Promise.all([supabase.from('listings').select('id,title,status').eq('host_id',user.id),supabase.from('bookings').select('id,status,total_price,currency').eq('host_id',user.id)]);const ids=(l.data||[]).map(x=>x.id);const r=ids.length?await supabase.from('reviews').select('rating,listing_id').in('listing_id',ids):{data:[]};const o=await supabase.from('seasonal_offers').select('id,title,discount_percent,starts_on,ends_on,listing_id,active').eq('host_id',user.id).order('created_at',{ascending:false}).limit(10);if(active){setRows(l.data||[]);setBookings(b.data||[]);setReviews(r.data||[]);setOffers(o.data||[]);setLoading(false)}})();return()=>{active=false}},[user?.id])
  const completed=bookings.filter(x=>x.status==='completed').length
  const revenueByCurrency=bookings.filter(x=>['accepted','completed'].includes(x.status)&&Number(x.total_price)>0).reduce((acc,x)=>{const currency=x.currency||'MAD';acc[currency]=(acc[currency]||0)+Number(x.total_price);return acc},{})
  const revenueLabel=Object.entries(revenueByCurrency).length?Object.entries(revenueByCurrency).map(([currency,total])=>money(total,currency)).join(' · '):'—'
  const avg=reviews.length?reviews.reduce((a,x)=>a+Number(x.rating||0),0)/reviews.length:0
  async function createOffer(e){e.preventDefault();setBusy(true);setMessage('');const listing=rows.find(x=>x.id===offerForm.listing_id);if(!listing){setBusy(false);setMessage('Choisissez une annonce.');return}const {error}=await supabase.from('seasonal_offers').insert({host_id:user.id,...offerForm,discount_percent:Number(offerForm.discount_percent),active:true});setBusy(false);setMessage(error?error.message:'Offre saisonnière créée.');if(!error){const q=await supabase.from('seasonal_offers').select('id,title,discount_percent,starts_on,ends_on,listing_id,active').eq('host_id',user.id).order('created_at',{ascending:false}).limit(10);setOffers(q.data||[])}}
  return <section className="lh-feature-section"><div className="lh-section-heading"><small>ESPACE PARTENAIRE</small><h2>Tableau de bord hôte</h2><p>Suivez vos performances et gérez vos offres.</p></div>{loading?<p>Chargement des statistiques…</p>:<><div className="lh-metric-grid"><div><b>{rows.length}</b><span>Annonces</span></div><div><b>{rows.filter(x=>x.status==='published').length}</b><span>Publiées</span></div><div><b>{bookings.length}</b><span>Réservations</span></div><div><b>{completed}</b><span>Séjours terminés</span></div><div><b>{avg?avg.toFixed(1)+'/5':'—'}</b><span>Note moyenne</span></div><div><b>{revenueLabel}</b><span>Revenus confirmés · par devise</span></div></div><SuperhostBadge average={avg} reviews={reviews.length} completed={completed}/><p className="lh-muted">Le statut Superhost est calculé automatiquement : note ≥ 4,8, au moins 10 avis et 5 séjours terminés.</p></>}
  <div className="lh-offer-manager"><h3>Créer une offre saisonnière</h3>{!rows.length?<p>Ajoutez d’abord une annonce.</p>:<form onSubmit={createOffer}><label>Logement<select required value={offerForm.listing_id} onChange={e=>setOfferForm(p=>({...p,listing_id:e.target.value}))}><option value="">Choisir une annonce</option>{rows.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label><label>Nom de l’offre<input required maxLength="100" value={offerForm.title} onChange={e=>setOfferForm(p=>({...p,title:e.target.value}))}/></label><div className="profile-grid"><label>Réduction (%)<input type="number" min="1" max="80" value={offerForm.discount_percent} onChange={e=>setOfferForm(p=>({...p,discount_percent:e.target.value}))}/></label><label>Début<input type="date" required value={offerForm.starts_on} onChange={e=>setOfferForm(p=>({...p,starts_on:e.target.value}))}/></label><label>Fin<input type="date" min={offerForm.starts_on} required value={offerForm.ends_on} onChange={e=>setOfferForm(p=>({...p,ends_on:e.target.value}))}/></label></div><button className="primary" disabled={busy}>{busy?'Création…':'Publier l’offre'}</button></form>}{message&&<p className="lh-muted">{message}</p>}{offers.length>0&&<div className="lh-offer-list">{offers.map(o=><div key={o.id}><b>{o.title}</b><span>-{o.discount_percent}% · {o.starts_on} → {o.ends_on}</span></div>)}</div>}</div></section>
}

function LoyaltyPanel({ supabase, user }) {
  const [transactions,setTransactions]=useState([])
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  async function refresh(){if(!user)return;setLoading(true);const {data,error}=await supabase.from('loyalty_transactions').select('id,points_delta,transaction_type,description,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);setTransactions(error?[]:(data||[]));if(error)setMessage(error.message);setLoading(false)}
  useEffect(()=>{let active=true;if(!user){setTransactions([]);setLoading(false);return}supabase.from('loyalty_transactions').select('id,points_delta,transaction_type,description,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30).then(({data,error})=>{if(active){setTransactions(error?[]:(data||[]));if(error)setMessage(error.message);setLoading(false)}});return()=>{active=false}},[user?.id])
  if(!user)return null
  const score=transactions.reduce((sum,x)=>sum+Number(x.points_delta||0),0), next=1000-(score%1000)
  async function redeem(){if(score<1000)return;setBusy(true);setMessage('');const {data,error}=await supabase.rpc('redeem_loyalty_points',{p_points:1000});setBusy(false);if(error){setMessage(error.message);return}const voucher=Array.isArray(data)?data[0]:data;setMessage(voucher?.voucher_code?'Bon de 50 MAD créé : '+voucher.voucher_code+'. Présentez ce code à LocaHome pour l’appliquer.':'Bon de réduction créé.');await refresh()}
  return <section className="lh-feature-section"><div className="lh-section-heading"><small>LOCAHOME REWARDS</small><h2>Programme fidélité</h2><p>50 points par séjour terminé. 1 000 points = un bon de réduction de 50 MAD.</p></div><div className="lh-loyalty-card"><b>{score.toLocaleString('fr-FR')} points</b><span>{Math.floor(score/1000)>0?'Membre fidèle':'Niveau découverte'}</span><div className="lh-progress"><i style={{width:(score%1000)/10+'%'}}/></div><small>{next} points avant le prochain bon. Les points sont crédités automatiquement une seule fois par séjour terminé.</small><button className="primary" disabled={busy||score<1000} onClick={redeem}>{busy?'Traitement…':'Échanger 1 000 points contre 50 MAD'}</button>{message&&<small>{message}</small>}</div><div className="lh-reward-history"><h3>Historique des points</h3>{loading?'Chargement…':transactions.length?transactions.map(x=><div key={x.id}><span>{x.description} · {new Date(x.created_at).toLocaleDateString('fr-FR')}</span><b className={x.points_delta<0?'negative':'positive'}>{x.points_delta>0?'+':''}{x.points_delta}</b></div>):<p>Les points apparaîtront après votre premier séjour terminé.</p>}</div></section>
}

function BusinessPortal({ supabase, user }) {
  const [form,setForm]=useState({company_name:'',contact_name:'',work_email:user?.email||'',phone:'',city:'',expected_monthly_bookings:'',details:''})
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  if(!user)return <section className="lh-feature-section"><div className="lh-section-heading"><small>LOCAHOME BUSINESS</small><h2>Solutions pour les entreprises</h2><p>Centralisez les séjours de vos collaborateurs et demandez un accompagnement dédié.</p></div><p>Connectez-vous pour envoyer une demande professionnelle.</p></section>
  async function submit(e){e.preventDefault();setBusy(true);setMessage('');const {error}=await supabase.from('business_inquiries').insert({user_id:user.id,...form,expected_monthly_bookings:form.expected_monthly_bookings?Number(form.expected_monthly_bookings):null});setBusy(false);setMessage(error?error.message:'Votre demande professionnelle a été envoyée. Notre équipe pourra vous recontacter.');if(!error)setForm(p=>({...p,details:''}))}
  return <section className="lh-feature-section"><div className="lh-section-heading"><small>LOCAHOME BUSINESS</small><h2>Des séjours simplifiés pour vos équipes</h2><p>Une demande dédiée pour les entreprises, déplacements et hébergements récurrents.</p></div><form className="lh-business-form" onSubmit={submit}><div className="profile-grid"><label>Entreprise<input required value={form.company_name} onChange={e=>setForm(p=>({...p,company_name:e.target.value}))}/></label><label>Nom du contact<input required value={form.contact_name} onChange={e=>setForm(p=>({...p,contact_name:e.target.value}))}/></label><label>E-mail professionnel<input type="email" required value={form.work_email} onChange={e=>setForm(p=>({...p,work_email:e.target.value}))}/></label><label>Téléphone<input value={form.phone} onChange={e=>setForm(p=>({...p,phone:e.target.value}))}/></label><label>Ville<input value={form.city} onChange={e=>setForm(p=>({...p,city:e.target.value}))}/></label><label>Réservations mensuelles estimées<input type="number" min="1" max="10000" value={form.expected_monthly_bookings} onChange={e=>setForm(p=>({...p,expected_monthly_bookings:e.target.value}))}/></label></div><label>Votre besoin<textarea rows="3" value={form.details} onChange={e=>setForm(p=>({...p,details:e.target.value}))}/></label><button className="primary" disabled={busy}>{busy?'Envoi…':'Envoyer la demande'}</button>{message&&<p className="lh-muted">{message}</p>}</form></section>
}

function FraudReport({ supabase, user, listing }) {
 const [reason,setReason]=useState('suspected_scam'),[details,setDetails]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 if(!listing)return null
 async function send(e){e.preventDefault();if(!user){setMessage('Connectez-vous pour signaler cette annonce.');return}setBusy(true);const {error}=await supabase.from('listing_reports').insert({listing_id:listing.id,reporter_id:user.id,reason,details:details.trim()||null,status:'open'});setBusy(false);setMessage(error?error.message:'Signalement envoyé à notre équipe de modération.');if(!error)setDetails('')}
 return <form className="lh-fraud-form" onSubmit={send}><h3>Signaler une annonce suspecte</h3><select value={reason} onChange={e=>setReason(e.target.value)}><option value="suspected_scam">Suspicion d’arnaque</option><option value="fake_listing">Fausse annonce</option><option value="incorrect_information">Informations incorrectes</option><option value="inappropriate_content">Contenu inapproprié</option><option value="other">Autre</option></select><textarea rows="2" maxLength="1500" placeholder="Décrivez le problème (facultatif)" value={details} onChange={e=>setDetails(e.target.value)}/><button className="outline" disabled={busy}>{busy?'Envoi…':'Envoyer un signalement'}</button>{message&&<small>{message}</small>}</form>
}


function AdminGrowthDashboard({supabase}) {
 const [stats,setStats]=useState(null),[risks,setRisks]=useState([]),[message,setMessage]=useState('')
 useEffect(()=>{let active=true;(async()=>{const [l,b,r,q]=await Promise.all([supabase.from('listings').select('id,title,city,status,created_at'),supabase.from('bookings').select('id,status,total_price,currency'),supabase.from('listing_reports').select('id,listing_id,reason,status,created_at').eq('status','open'),supabase.from('business_inquiries').select('id,status')]);if(!active)return;const err=[l.error,b.error,r.error,q.error].find(Boolean);if(err)setMessage(err.message);const reports=r.data||[],groups=new Map();reports.forEach(x=>groups.set(x.listing_id,(groups.get(x.listing_id)||0)+1));const listings=l.data||[];setStats({listings:listings.length,published:listings.filter(x=>x.status==='published').length,bookings:(b.data||[]).length,completed:(b.data||[]).filter(x=>x.status==='completed').length,openReports:reports.length,business:(q.data||[]).filter(x=>x.status==='new').length});setRisks([...groups.entries()].filter(([,n])=>n>=2).map(([id,n])=>({listing:listings.find(x=>x.id===id),count:n})).filter(x=>x.listing))})();return()=>{active=false}},[supabase])
 return <section className="lh-feature-section"><div className="lh-section-heading"><small>VUE GLOBALE</small><h2>Centre de pilotage LocaHome</h2><p>Indicateurs opérationnels et alertes de modération à examiner.</p></div>{message&&<p className="lh-muted">{message}</p>}{stats&&<div className="lh-metric-grid"><div><b>{stats.listings}</b><span>Annonces</span></div><div><b>{stats.published}</b><span>Publiées</span></div><div><b>{stats.bookings}</b><span>Réservations</span></div><div><b>{stats.completed}</b><span>Séjours terminés</span></div><div><b>{stats.openReports}</b><span>Signalements ouverts</span></div><div><b>{stats.business}</b><span>Demandes Business</span></div></div>}<div className="lh-risk-panel"><h3>Alertes anti-fraude à vérifier</h3><p>Priorité élevée lorsqu’une annonce reçoit au moins deux signalements ouverts. Ces signaux aident l’équipe à examiner les dossiers, sans suspendre automatiquement les hôtes.</p>{risks.length?risks.map(x=><article key={x.listing.id}><b>{x.listing.title}</b><span>{x.listing.city} · {x.count} signalements ouverts</span></article>):<small>Aucune annonce avec plusieurs signalements ouverts actuellement.</small>}</div></section>
}

function BusinessInbox({supabase}) {
 const [rows,setRows]=useState([]),[message,setMessage]=useState('')
 useEffect(()=>{let active=true;supabase.from('business_inquiries').select('id,company_name,contact_name,work_email,phone,city,expected_monthly_bookings,details,status,created_at').order('created_at',{ascending:false}).limit(50).then(({data,error})=>{if(active){setRows(data||[]);if(error)setMessage(error.message)}});return()=>{active=false}},[])
 async function change(id,status){const {error}=await supabase.from('business_inquiries').update({status}).eq('id',id);if(error){setMessage(error.message);return}setRows(v=>v.map(x=>x.id===id?{...x,status}:x))}
 return <section className="lh-feature-section"><div className="lh-section-heading"><small>ADMINISTRATION</small><h2>Demandes LocaHome Business</h2><p>Demandes professionnelles reçues.</p></div>{message&&<p className="lh-muted">{message}</p>}{rows.length?rows.map(x=><article className="lh-business-lead" key={x.id}><b>{x.company_name}</b><span>{x.contact_name} · {x.work_email}</span><span>{[x.city,x.phone].filter(Boolean).join(' · ')}</span><span>{x.expected_monthly_bookings||'—'} réservations/mois</span>{x.details&&<p>{x.details}</p>}<select value={x.status} onChange={e=>change(x.id,e.target.value)}><option value="new">Nouvelle</option><option value="contacted">Contactée</option><option value="qualified">Qualifiée</option><option value="closed">Clôturée</option></select></article>):<p>Aucune demande professionnelle pour le moment.</p>}</section>
}

export default function GlobalFeatures({supabase,user,hostStatus,isAdmin,listings=[],selectedListing,onSelectListing,onChooseCity,language='fr'}) {
 const [offers,setOffers]=useState([])
 useEffect(()=>{let active=true;if(!supabase){setOffers([]);return()=>{active=false}}supabase.from('seasonal_offers').select('id,title,discount_percent,starts_on,ends_on,listing_id').eq('active',true).lte('starts_on',new Date().toISOString().slice(0,10)).gte('ends_on',new Date().toISOString().slice(0,10)).then(({data})=>{if(active)setOffers(data||[])});return()=>{active=false}},[listings.length])
 const offerRows=offers.map(o=>({...o,listing:listings.find(l=>l.id===o.listing_id)})).filter(o=>o.listing)
 return <div className="lh-growth-hub">
  <CityExplorer listings={listings} onChoose={onChooseCity} onSelectListing={onSelectListing}/>
  <PriceMap listings={listings} onSelect={onSelectListing} language={language}/>
  {offerRows.length>0&&<section className="lh-feature-section"><div className="lh-section-heading"><small>OFFRES LIMITÉES</small><h2>Offres saisonnières</h2></div><div className="lh-offer-cards">{offerRows.map(o=><button key={o.id} onClick={()=>onSelectListing({...o.listing,seasonal_discount:Number(o.discount_percent),seasonal_offer_title:o.title,seasonal_offer_starts_on:o.starts_on,seasonal_offer_ends_on:o.ends_on})}><b>-{o.discount_percent}%</b><strong>{o.title}</strong><span>{o.listing.title} · {o.listing.city}</span><strong>{money(nightPrice(o.listing)*(1-Number(o.discount_percent)/100),o.listing.currency)}{priceUnit(o.listing)}</strong></button>)}</div></section>}
  {user&&<>{hostStatus==='approved'&&<HostGrowthDashboard supabase={supabase} user={user} listings={listings}/>}<LoyaltyPanel supabase={supabase} user={user}/></>}
  <BusinessPortal supabase={supabase} user={user}/>
  {isAdmin&&<><AdminGrowthDashboard supabase={supabase}/><BusinessInbox supabase={supabase}/></>}
  {selectedListing&&<FraudReport supabase={supabase} user={user} listing={selectedListing}/>}
  <section className="lh-feature-section"><div className="lh-section-heading"><small>PRIX TRANSPARENTS</small><h2>Suivez les baisses de prix</h2><p>Enregistrez une alerte depuis chaque logement pour suivre votre budget.</p></div><div className="lh-alert-list">{listings.filter(x=>x.status==='published').slice(0,6).map(x=><article key={x.id}><b>{x.title}</b><span>{money(nightPrice(x),x.currency)}{priceUnit(x)}</span><PriceAlert supabase={supabase} user={user} listing={x}/></article>)}</div></section>
 </div>
}
