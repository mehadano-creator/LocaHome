import { useEffect, useRef, useState } from 'react'

let leafletPromise
function loadLeaflet(){
 if(window.L)return Promise.resolve(window.L)
 if(!leafletPromise){
  leafletPromise=new Promise((resolve,reject)=>{
   if(!document.querySelector('link[data-locahome-leaflet]')){const link=document.createElement('link');link.rel='stylesheet';link.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';link.dataset.locahomeLeaflet='true';document.head.appendChild(link)}
   const existing=document.querySelector('script[data-locahome-leaflet]')
   if(existing){existing.addEventListener('load',()=>resolve(window.L),{once:true});existing.addEventListener('error',reject,{once:true});if(window.L)resolve(window.L);return}
   const script=document.createElement('script');script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';script.async=true;script.dataset.locahomeLeaflet='true';script.onload=()=>resolve(window.L);script.onerror=()=>reject(new Error('La carte ne peut pas être chargée.'));document.head.appendChild(script)
  })
 }
 return leafletPromise
}
const money=(listing,formatPrice)=>{const value=listing.price_per_night??listing.price_per_day??listing.nightly_price??listing.price_per_month??listing.monthly_price??listing.price??listing.rent_price;const currency=listing.currency||'MAD';if(value===null||value===undefined||value==='')return 'Prix sur demande';const formatted=formatPrice?formatPrice(value,currency):new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(Number(value))+' '+currency;const period=listing.price_per_night!==undefined&&listing.price_per_night!==null?' / nuit':listing.price_per_day!==undefined&&listing.price_per_day!==null?' / jour':listing.price_per_month!==undefined&&listing.price_per_month!==null?' / mois':'';return formatted+period}
const delay=(ms)=>new Promise(resolve=>setTimeout(resolve,ms))
const cityIcons={
 'casablanca':'🏙️','الدار البيضاء':'🏙️','casa':'🏙️',
 'rabat':'🏛️','الرباط':'🏛️',
 'marrakech':'🕌','مراكش':'🕌',
 'tangier':'⚓','tanger':'⚓','طنجة':'⚓',
 'agadir':'🌴','أكادير':'🌴',
 'fes':'🧿','fez':'🧿','فاس':'🧿',
 'meknes':'🏰','مكناس':'🏰',
 'tetouan':'⛰️','تطوان':'⛰️',
 'essaouira':'🌊','الصويرة':'🌊',
 'oujda':'🌿','وجدة':'🌿',
 'kenitra':'🌳','القنيطرة':'🌳',
 ' el jadida':'⛵','el jadida':'⛵','الجديدة':'⛵',
 'chefchaouen':'💠','شفشاون':'💠',
 'beni mellal':'🌄','بني ملال':'🌄',
 'nador':'🌅','الناظور':'🌅',
 'laayoune':'☀️','العيون':'☀️',
 'dakhla':'🏄','الداخلة':'🏄'
}
const cityIcon=(city='')=>cityIcons[String(city).trim().toLowerCase()]||'📍'
const listingRating=(item)=>{
 const value=Number(item.average_rating??item.avg_rating??item.rating??item.review_rating)
 return Number.isFinite(value)&&value>0?value:null
}
async function resolveCoordinates(listing){
 const lat=Number(listing.latitude),lon=Number(listing.longitude)
 if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(listing.latitude!==null&&listing.latitude!==''&&listing.longitude!==null&&listing.longitude!==''))return [lat,lon]
 const query=[listing.address,listing.city,listing.country].filter(Boolean).join(', ')
 if(!query)return null
 const key='locahome-map-geocode:'+query.toLowerCase()
 try{const saved=localStorage.getItem(key);if(saved){const p=JSON.parse(saved);if(Number.isFinite(p.lat)&&Number.isFinite(p.lon))return [p.lat,p.lon]}}catch{}
 try{const url='https://photon.komoot.io/api/?limit=1&lang=en&q='+encodeURIComponent(query);const response=await fetch(url);if(!response.ok)return null;const json=await response.json();const coordinates=json?.features?.[0]?.geometry?.coordinates;if(!coordinates)return null;const result=[Number(coordinates[1]),Number(coordinates[0])];try{localStorage.setItem(key,JSON.stringify({lat:result[0],lon:result[1]}))}catch{}return result}catch{return null}
}
export default function MapSearch({listings=[],onSelectListing,formatPrice,focusListingId,language='fr'}){
 const labels={fr:{title:'Logements à louer sur la carte',shown:'emplacement(s) affiché(s)',hint:'Les annonces sans coordonnées sont placées de façon indicative à partir de leur adresse ou de leur ville.',all:'Voir tous les logements',me:'Ma position',loading:'Chargement des emplacements…',legend:'Prix par nuit ou par mois',explore:'Déplacez la carte et zoomez pour explorer',open:'Voir le logement',approx:'Position indicative basée sur l’adresse ou la ville',none:'Aucun logement publié à afficher sur la carte.'},ar:{title:'أماكن الكراء على الخريطة',shown:'موقعاً معروضاً',hint:'الإعلانات التي لا تتوفر على إحداثيات دقيقة تظهر في موقع تقريبي حسب العنوان أو المدينة.',all:'عرض جميع أماكن الكراء',me:'موقعي',loading:'جارٍ تحميل المواقع…',legend:'السعر لليلة أو للشهر',explore:'حرّك الخريطة وكبّر لاستكشاف الأماكن',open:'عرض السكن',approx:'موقع تقريبي حسب العنوان أو المدينة',none:'لا توجد أماكن كراء منشورة لعرضها حالياً.'},en:{title:'Rental homes on the map',shown:'location(s) shown',hint:'Listings without coordinates are placed approximately using their address or city.',all:'Show all rentals',me:'My location',loading:'Loading locations…',legend:'Price per night or month',explore:'Drag and zoom the map to explore',open:'View listing',approx:'Approximate position based on address or city',none:'No published rentals to display yet.'}};
 const t=labels[language]||labels.fr;
 const mapElement=useRef(null),mapRef=useRef(null),markersRef=useRef(null),listingsRef=useRef(listings),formatPriceRef=useRef(formatPrice),[mapError,setMapError]=useState(''),[locatedCount,setLocatedCount]=useState(0),[mapReady,setMapReady]=useState(false)
 listingsRef.current=listings
 formatPriceRef.current=formatPrice
 useEffect(()=>{
  let cancelled=false
  let resizeObserver=null
  let resizeTimer=null
  let resizeHandler=null
  loadLeaflet().then(async L=>{
   if(cancelled||!mapElement.current)return
   const map=L.map(mapElement.current,{scrollWheelZoom:false,preferCanvas:true}).setView([31.8,-7.1],5.5)
   mapRef.current=map
   L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map)
   markersRef.current=L.featureGroup().addTo(map)
   // Recalculate Leaflet dimensions whenever responsive layout, browser chrome,
   // or device orientation changes (including Android desktop-site emulation).
   const invalidateMapSize=()=>{if(!cancelled)window.requestAnimationFrame(()=>{if(!cancelled&&mapRef.current===map)map.invalidateSize({pan:false})})}
   resizeHandler=invalidateMapSize
   if(typeof ResizeObserver!=='undefined'&&mapElement.current){resizeObserver=new ResizeObserver(invalidateMapSize);resizeObserver.observe(mapElement.current)}
   window.addEventListener('resize',invalidateMapSize,{passive:true})
   window.addEventListener('orientationchange',invalidateMapSize,{passive:true})
   resizeTimer=window.setTimeout(invalidateMapSize,180)
   // Use the latest listings: the map can finish loading after the first data fetch.
   await refreshMarkers(L,map,listingsRef.current,cancelled,formatPriceRef.current)
   invalidateMapSize()
  }).catch(error=>{if(!cancelled)setMapError(error.message||'Erreur de chargement de la carte.')})
  return()=>{cancelled=true;if(resizeObserver)resizeObserver.disconnect();if(resizeTimer)window.clearTimeout(resizeTimer);if(resizeHandler){window.removeEventListener('resize',resizeHandler);window.removeEventListener('orientationchange',resizeHandler)}if(mapRef.current){mapRef.current.remove();mapRef.current=null;markersRef.current=null}}
 },[])
 useEffect(()=>{let cancelled=false;const map=mapRef.current;if(!map||!window.L)return;refreshMarkers(window.L,map,listings,cancelled,formatPrice);return()=>{cancelled=true}},[listings,formatPrice])
 useEffect(()=>{const map=mapRef.current,group=markersRef.current;if(!focusListingId||!map||!group)return;group.eachLayer(marker=>{if(marker.listingId===String(focusListingId)){map.flyTo(marker.getLatLng(),Math.max(map.getZoom(),14),{duration:.65});marker.openPopup()}})},[focusListingId,locatedCount])
 function fitAll(){const group=markersRef.current,map=mapRef.current;if(!group||!map)return;const bounds=group.getBounds();if(bounds.isValid())map.fitBounds(bounds.pad(.15),{maxZoom:13})}
 function locateMe(){const map=mapRef.current;if(!map)return;if(!navigator.geolocation){setMapError('La géolocalisation n’est pas disponible sur cet appareil.');return}navigator.geolocation.getCurrentPosition(position=>{setMapError('');map.flyTo([position.coords.latitude,position.coords.longitude],14,{duration:.7})},()=>setMapError('Autorisez la localisation pour afficher votre position.'),{enableHighAccuracy:true,timeout:10000})}
 async function refreshMarkers(L,map,items,cancelled,formatPrice){
  const group=markersRef.current;if(!group)return
  group.clearLayers();setLocatedCount(0);setMapError('')
  const bounds=[]
  const placedPoints=[]
  for(let index=0;index<items.length;index++){
   if(cancelled)return
   const item=items[index]
   const coords=await resolveCoordinates(item)
   if(cancelled)return
   if(!coords){if(index<items.length-1)await delay(100);continue}
   const [lat,lon]=coords
   const label=money(item,formatPrice)
   const placeLabel=item.city||item.address||item.country||'LocaHome';const safe=(value)=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;');const thumbnail=item.imageUrl||item.cover_image_url||item.image_url||'';const thumbnailMarkup=thumbnail?'<img class="lh-price-marker-image" src="'+safe(thumbnail)+'" alt="" loading="lazy">':'<span class="lh-price-marker-placeholder" aria-hidden="true">⌂</span>';const icon=L.divIcon({className:'lh-price-marker-wrap',html:'<span class="lh-price-marker">'+thumbnailMarkup+'<span class="lh-price-marker-copy"><small>'+safe(placeLabel)+'</small><b>'+safe(label)+'</b></span></span>',iconSize:[190,64],iconAnchor:[0,32]})
   const marker=L.marker([lat,lon],{icon,keyboard:true,title:(item.title||'Logement')+' · '+label});marker.listingId=String(item.id)
   const popup=document.createElement('div');popup.className='lh-map-popup'
   const title=document.createElement('strong');title.textContent=item.title||'Logement LocaHome';popup.appendChild(title)
   const place=document.createElement('span');place.textContent=[item.city,item.country].filter(Boolean).join(', ');popup.appendChild(place)
   const price=document.createElement('b');price.textContent=label+(item.price_per_night?' / nuit':item.price_per_month?' / mois':'');popup.appendChild(price)
   const ratingValue=listingRating(item);const ratingLine=document.createElement('span');ratingLine.className='lh-map-rating';ratingLine.textContent=ratingValue?'★'.repeat(Math.round(ratingValue))+'☆'.repeat(5-Math.round(ratingValue))+' '+ratingValue.toFixed(1):'☆ ☆ ☆ ☆ ☆';popup.appendChild(ratingLine)
   const approximate=!(item.latitude!==null&&item.latitude!==''&&item.longitude!==null&&item.longitude!=='');if(approximate){const note=document.createElement('small');note.textContent=t.approx;popup.appendChild(note)}
   const open=document.createElement('button');open.type='button';open.textContent=t.open;open.addEventListener('click',()=>onSelectListing?.(item));popup.appendChild(open)
   marker.bindPopup(popup,{closeButton:true,autoPan:true}).addTo(group);marker.on('click',()=>{});
   bounds.push([lat,lon]);setLocatedCount(bounds.length)
   await delay(80)
  }
  if(bounds.length===1)map.setView(bounds[0],13)
  else if(bounds.length>1)map.fitBounds(L.latLngBounds(bounds).pad(0.15),{maxZoom:13})
 }
 return <div className="lh-map-shell" id="locahome-map">
  <div className="lh-map-heading"><div><b>{t.title}</b><small>{locatedCount} {t.shown} · {listings.length} annonce(s) publiée(s)</small></div>
   <div className="lh-map-tools"><button type="button" onClick={fitAll}>{t.all}</button><button type="button" onClick={locateMe}>{t.me}</button></div>
  </div>
  <div className="lh-map-canvas" ref={mapElement} role="application" aria-label={t.title}/>
  {mapError&&<div className="lh-map-error">{mapError}</div>}
  {!mapError&&listings.length>0&&locatedCount===0&&<div className="lh-map-hint">{t.loading} {t.hint}</div>}
  {!listings.length&&<div className="lh-map-hint">{t.none}</div>}
  <div className="lh-map-legend"><span>{t.legend}</span><span>{t.explore}</span></div>
 </div>
}
