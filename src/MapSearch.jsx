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
const money=(listing,formatPrice)=>{const value=listing.price_per_night??listing.price_per_month;const currency=listing.currency||'MAD';if(value===null||value===undefined||value==='')return 'Prix sur demande';return formatPrice?formatPrice(value,currency):new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(Number(value))+' '+currency}
const delay=(ms)=>new Promise(resolve=>setTimeout(resolve,ms))
async function resolveCoordinates(listing){
 const lat=Number(listing.latitude),lon=Number(listing.longitude)
 if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(listing.latitude!==null&&listing.latitude!==''&&listing.longitude!==null&&listing.longitude!==''))return [lat,lon]
 const query=[listing.address,listing.city,listing.country].filter(Boolean).join(', ')
 if(!query)return null
 const key='locahome-map-geocode:'+query.toLowerCase()
 try{const saved=localStorage.getItem(key);if(saved){const p=JSON.parse(saved);if(Number.isFinite(p.lat)&&Number.isFinite(p.lon))return [p.lat,p.lon]}}catch{}
 try{const url='https://photon.komoot.io/api/?limit=1&lang=en&q='+encodeURIComponent(query);const response=await fetch(url);if(!response.ok)return null;const json=await response.json();const coordinates=json?.features?.[0]?.geometry?.coordinates;if(!coordinates)return null;const result=[Number(coordinates[1]),Number(coordinates[0])];try{localStorage.setItem(key,JSON.stringify({lat:result[0],lon:result[1]}))}catch{}return result}catch{return null}
}
export default function MapSearch({listings=[],onSelectListing,formatPrice,focusListingId}){
 const mapElement=useRef(null),mapRef=useRef(null),markersRef=useRef(null),[mapError,setMapError]=useState(''),[locatedCount,setLocatedCount]=useState(0)
 useEffect(()=>{
  let cancelled=false
  loadLeaflet().then(async L=>{
   if(cancelled||!mapElement.current)return
   const map=L.map(mapElement.current,{scrollWheelZoom:false,preferCanvas:true}).setView([31.8,-7.1],5.5)
   mapRef.current=map
   L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map)
   markersRef.current=L.featureGroup().addTo(map)
   await refreshMarkers(L,map,listings,cancelled,formatPrice)
   setTimeout(()=>map.invalidateSize(),120)
  }).catch(error=>{if(!cancelled)setMapError(error.message||'Erreur de chargement de la carte.')})
  return()=>{cancelled=true;if(mapRef.current){mapRef.current.remove();mapRef.current=null;markersRef.current=null}}
 },[])
 useEffect(()=>{let cancelled=false;const map=mapRef.current;if(!map||!window.L)return;refreshMarkers(window.L,map,listings,cancelled,formatPrice);return()=>{cancelled=true}},[listings,formatPrice])
 useEffect(()=>{const map=mapRef.current,group=markersRef.current;if(!focusListingId||!map||!group)return;group.eachLayer(marker=>{if(marker.listingId===String(focusListingId)){map.flyTo(marker.getLatLng(),Math.max(map.getZoom(),14),{duration:.65});marker.openPopup()}})},[focusListingId,locatedCount])
 function fitAll(){const group=markersRef.current,map=mapRef.current;if(!group||!map)return;const bounds=group.getBounds();if(bounds.isValid())map.fitBounds(bounds.pad(.15),{maxZoom:13})}
 function locateMe(){const map=mapRef.current;if(!map)return;if(!navigator.geolocation){setMapError('La géolocalisation n’est pas disponible sur cet appareil.');return}navigator.geolocation.getCurrentPosition(position=>{setMapError('');map.flyTo([position.coords.latitude,position.coords.longitude],14,{duration:.7})},()=>setMapError('Autorisez la localisation pour afficher votre position.'),{enableHighAccuracy:true,timeout:10000})}
 async function refreshMarkers(L,map,items,cancelled,formatPrice){
  const group=markersRef.current;if(!group)return
  group.clearLayers();setLocatedCount(0);setMapError('')
  const bounds=[]
  for(let index=0;index<items.length;index++){
   if(cancelled)return
   const item=items[index]
   const coords=await resolveCoordinates(item)
   if(cancelled)return
   if(!coords){if(index<items.length-1)await delay(100);continue}
   const [lat,lon]=coords
   const label=money(item,formatPrice)
   const icon=L.divIcon({className:'lh-price-marker-wrap',html:'<span class="lh-price-marker">'+label.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</span>',iconSize:null,iconAnchor:[0,0]})
   const marker=L.marker([lat,lon],{icon,keyboard:true,title:(item.title||'Logement')+' · '+label});marker.listingId=String(item.id)
   const popup=document.createElement('div');popup.className='lh-map-popup'
   const title=document.createElement('strong');title.textContent=item.title||'Logement LocaHome';popup.appendChild(title)
   const place=document.createElement('span');place.textContent=[item.city,item.country].filter(Boolean).join(', ');popup.appendChild(place)
   const price=document.createElement('b');price.textContent=label+(item.price_per_night?' / nuit':item.price_per_month?' / mois':'');popup.appendChild(price)
   const open=document.createElement('button');open.type='button';open.textContent='Voir le logement';open.addEventListener('click',()=>onSelectListing?.(item));popup.appendChild(open)
   marker.bindPopup(popup,{closeButton:true,autoPan:true}).addTo(group);marker.on('click',()=>{});
   bounds.push([lat,lon]);setLocatedCount(bounds.length)
   await delay(80)
  }
  if(bounds.length===1)map.setView(bounds[0],13)
  else if(bounds.length>1)map.fitBounds(L.latLngBounds(bounds).pad(0.15),{maxZoom:13})
 }
 return <div className="lh-map-shell" id="locahome-map"><div className="lh-map-heading"><div><b>Logements sur la carte</b><small>{locatedCount} emplacement(s) affiché(s) · prix indicatifs des annonces</small></div><div className="lh-map-tools" style={{display:"flex",flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap"}}><button type="button" style={{border:"1px solid #dedbe5",borderRadius:999,padding:"8px 12px",background:"#fff",color:"#6d28d9",fontWeight:700,cursor:"pointer"}} onClick={fitAll}>Voir tous les logements</button><button type="button" style={{border:"1px solid #dedbe5",borderRadius:999,padding:"8px 12px",background:"#fff",color:"#6d28d9",fontWeight:700,cursor:"pointer"}} onClick={locateMe}>Ma position</button></div></div><div className="lh-map-canvas" ref={mapElement} role="application" aria-label="Carte interactive des logements LocaHome"/>{mapError&&<div className="lh-map-error">{mapError}</div>}{!mapError&&listings.length>0&&locatedCount===0&&<div className="lh-map-hint">Chargement des emplacements… Les annonces sans adresse ou coordonnées précises ne peuvent pas encore être positionnées.</div>}<div className="lh-map-legend"><span>Prix par nuit ou par mois</span><span>Déplacez la carte et zoomez pour explorer</span></div></div>
}
