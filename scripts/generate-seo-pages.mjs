import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const baseUrl = 'https://locahome.mehadano.workers.dev'
const cities = {
  'Agadir':['Talborjt','Founty','Sonaba','Haut Founty','Cité Suisse','Hay Mohammadi','Anza','Bensergao','Tilila','Dakhla'],
  'Al Hoceïma':['Centre Ville','Mirador','Quemado','Sfiha'],
  'Azrou':['Centre Ville','Hay Salam'],
  'Béni Mellal':['Centre Ville','Ouled Hamdane','Hay Atlas'],
  'Berkane':['Centre Ville','Hay Al Qods'],
  'Berrechid':['Centre Ville','Hay Al Massira'],
  'Casablanca':['Maarif','Gauthier','Anfa','Ain Diab','Bourgogne','Racine','Californie','Sidi Maarouf','CIL','Oasis','Palmier','Belvédère','Les Princesses','Hay Hassani','Ain Sebaâ','Derb Sultan','2 Mars','La Gironde'],
  'Chefchaouen':['Médina','Ras El Maa','Ain Haouzi'],
  'Dakhla':['Centre Ville','Al Kassam','Hay Al Wakala'],
  'El Jadida':['Centre Ville','Sidi Bouzid','Moulay Abdellah','Hay Salam','Essaada'],
  'Errachidia':['Centre Ville','Moulay Ali Cherif'],
  'Essaouira':['Médina','Borj','Azlef','El Ghazoua','Diabat'],
  'Fès':['Ville Nouvelle','Agdal','Narjiss','Route d’Imouzzer','Saïss','Zouagha','Champ de Course','Mont Fleuri','Atlas','Médina'],
  'Fnideq':['Centre Ville','Ras Rmal'],
  'Guelmim':['Centre Ville','Hay Al Qods'],
  'Ifrane':['Centre Ville','Hay Riad'],
  'Kenitra':['Maamora','Centre Ville','Bir Rami','Val Fleury','Saknia','Ouled Oujih','Mehdia'],
  'Khémisset':['Centre Ville','Hay Salam'],
  'Khouribga':['Centre Ville','Hay Al Qods'],
  'Laâyoune':['Centre Ville','Al Wifaq','Al Matar'],
  'Larache':['Médina','Centre Ville','Maghrib Jadid'],
  'Marrakech':['Guéliz','Hivernage','Médina','Agdal','Palmeraie','Majorelle','Targa','Route de Casablanca','Route de Safi','Mhamid','Daoudiate','Semlalia'],
  'Meknès':['Hamria','Marjane','Ville Nouvelle','Bassatine','Plaisance','Toulal','Wislane','Médina'],
  'Mohammedia':['Centre Ville','Mannesmann','Parc','La Siesta','Monica','Les Sablettes','Rachidia','Wafa','El Alia'],
  'Nador':['Centre Ville','Hay Al Matar','Bouarg','Arekmane'],
  'Ouarzazate':['Centre Ville','Tabounte','Hay Al Wahda'],
  'Oujda':['Centre Ville','Al Qods','Hay Al Jami','Lazaret','Sidi Yahya','Isly'],
  'Rabat':['Agdal','Hay Riad','Hassan','Souissi','Océan','Médina','Yacoub El Mansour','Aviation','Akkari','Takaddoum','Diour Jamaa','Les Orangers','Hay Nahda','Mabella'],
  'Safi':['Médina','Centre Ville','Hay Salam'],
  'Salé':['Tabriquet','Bettana','Hay Salam','Sala Al Jadida','Laayayda','Sidi Moussa','Kariat Oulad Moussa','Médina'],
  'Sefrou':['Centre Ville','Médina'],
  'Settat':['Centre Ville','Hay Al Wahda'],
  'Sidi Ifni':['Centre Ville','Plage'],
  'Tanger':['Malabata','Iberia','Centre Ville','Marshan','Moulay Ismail','Boukhalef','Mesnana','Mghogha','Branes','Achakar','Route de Rabat'],
  'Tan-Tan':['Centre Ville','El Ouatia'],
  'Taourirt':['Centre Ville','Hay Al Qods'],
  'Taroudant':['Médina','Centre Ville','Hay Salam'],
  'Taza':['Médina','Centre Ville','Massira'],
  'Tétouan':['Mhannech','Wilaya','Saniat Rmel','Touilaa','Médina','Tamouda','Martil Centre','Cabo Negro'],
  'Tiznit':['Médina','Centre Ville','Hay Idzekri']
}
const slug = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const links = (items, makeHref) => items.map(item => '<a href="' + makeHref(item) + '">' + esc(item) + '</a>').join(' · ')
function page(data) {
 const breadcrumbs = [
  { name: 'Accueil', url: baseUrl + '/' },
  ...(data.city ? [{ name: data.city, url: baseUrl + '/villes/' + slug(data.city) + '/' }] : []),
  ...(data.area ? [{ name: data.area, url: data.canonical }] : [])
 ]
 const schema = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: data.title,
  description: data.description,
  url: data.canonical,
  inLanguage: 'fr-MA',
  isPartOf: { '@type': 'WebSite', name: 'LocaHome', url: baseUrl + '/' },
  breadcrumb: {
   '@type': 'BreadcrumbList',
   itemListElement: breadcrumbs.map((item, index) => ({
    '@type': 'ListItem', position: index + 1, name: item.name, item: item.url
   }))
  },
  ...(data.items?.length ? { mainEntity: {
   '@type': 'ItemList',
   itemListElement: data.items.map((item, index) => ({
    '@type': 'ListItem', position: index + 1, name: item,
    url: baseUrl + (data.city ? '/quartiers/' + slug(data.city) + '/' + slug(item) + '/' : '/villes/' + slug(item) + '/')
   }))
  }} : {})
 }
 const schemaJson = JSON.stringify(schema).replaceAll('<', '\\u003c')
 const crumbHtml = breadcrumbs.map((item, index) =>
  (index ? '<span aria-hidden="true">/</span>' : '') +
  (index === breadcrumbs.length - 1
   ? '<span aria-current="page">' + esc(item.name) + '</span>'
   : '<a href="' + item.url + '">' + esc(item.name) + '</a>')
 ).join('')
 return '<!doctype html>\\n<html lang="fr-MA"><head>\\n' +
 '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
 '<meta name="theme-color" content="#7c3aed"><meta name="robots" content="index,follow,max-image-preview:large">' +
 '<title>' + esc(data.title) + '</title><meta name="description" content="' + esc(data.description) + '">' +
 '<link rel="canonical" href="' + data.canonical + '">' +
 '<meta property="og:site_name" content="LocaHome"><meta property="og:title" content="' + esc(data.title) + '">' +
 '<meta property="og:description" content="' + esc(data.description) + '"><meta property="og:type" content="website">' +
 '<meta property="og:url" content="' + data.canonical + '"><meta property="og:locale" content="fr_MA">' +
 '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="' + esc(data.title) + '">' +
 '<meta name="twitter:description" content="' + esc(data.description) + '">' +
 '<link rel="icon" href="/locahome-mark.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest">' +
 '<script type="application/ld+json">' + schemaJson + '</script>' +
 '<style>' +
 ':root{font-family:Inter,"DM Sans",Arial,sans-serif;color:#241137;background:#f8f6fc;font-synthesis:none;text-rendering:optimizeLegibility}' +
 '*{box-sizing:border-box}body{margin:0;min-height:100vh;padding:24px;background:radial-gradient(ellipse at 85% 0%,#eadcff 0,transparent 38%),#f8f6fc;color:#241137}' +
 'a{color:inherit}header,main,footer{width:min(100%,980px);margin-inline:auto}header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 2px 24px}' +
 '.brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:900;letter-spacing:-.5px}.brand img{width:34px;height:34px;padding:5px;border-radius:10px;background:#1a0a2d}' +
 '.brand span{font-size:19px}.brand small{display:block;margin-top:2px;color:#756482;font-size:9px;letter-spacing:1.2px}' +
 '.top-note{color:#756482;font-size:12px;font-weight:700}main{padding:clamp(24px,6vw,56px);border:1px solid #e6dcef;border-radius:26px;background:#fff;box-shadow:0 24px 70px #24113712}' +
 '.crumbs{display:flex;flex-wrap:wrap;gap:9px;align-items:center;color:#897b96;font-size:12px}.crumbs a{text-decoration:none}.crumbs a:hover{color:#7c3aed;text-decoration:underline}' +
 '.eyebrow{display:inline-flex;margin-top:28px;padding:8px 12px;border:1px solid #e2d0fb;border-radius:999px;background:#f5edff;color:#6c28b5;font-size:10px;font-weight:900;letter-spacing:1.4px}' +
 'h1{max-width:760px;margin:16px 0 12px;font-size:clamp(30px,5.5vw,52px);line-height:1.08;letter-spacing:-1.8px;color:#241137}' +
 '.intro{max-width:720px;margin:0;color:#71627f;font-size:15px;line-height:1.85}.cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;margin:24px 0 34px;padding:14px 21px;border-radius:13px;background:linear-gradient(110deg,#6d28d9,#9333ea);color:#fff;text-decoration:none;font-size:13px;font-weight:850;box-shadow:0 9px 22px #7c3aed35;transition:transform .18s,box-shadow .18s}' +
 '.cta:hover{transform:translateY(-2px);box-shadow:0 13px 28px #7c3aed45}.directory{padding-top:25px;border-top:1px solid #eee7f5}.directory h2{margin:0 0 10px;font-size:18px;letter-spacing:-.4px}.directory p{margin:0;color:#756482;line-height:1.8}' +
 '.directory a{display:inline-flex;margin:7px 10px 7px 0;padding:8px 11px;border:1px solid #e9def4;border-radius:999px;background:#fbf9fe;color:#63309b;text-decoration:none;font-size:12px;font-weight:650}.directory a:hover{border-color:#bd93ee;background:#f4eaff}' +
 '.trust{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:26px}.trust div{padding:13px;border:1px solid #eee7f5;border-radius:13px;background:#fcfaff}.trust b{display:block;font-size:12px}.trust small{display:block;margin-top:4px;color:#81728d;font-size:10px;line-height:1.5}' +
 'footer{display:flex;justify-content:space-between;gap:12px;padding:20px 4px;color:#897b96;font-size:11px}footer a{color:#7134b3;text-decoration:none;font-weight:700}' +
 '@media(max-width:620px){body{padding:12px}.top-note{font-size:10px}main{padding:23px 19px;border-radius:19px}.intro{font-size:13px}.trust{grid-template-columns:1fr}.trust div{padding:11px}.directory a{font-size:11px;margin:5px 5px 5px 0}footer{flex-direction:column}}' +
 '@media(prefers-color-scheme:dark){body{background:radial-gradient(ellipse at 85% 0%,#32144f 0,transparent 42%),#10071b;color:#f6efff}.brand small,.top-note,footer{color:#b9a8cb}main{background:#1b0d2b;border-color:#4a2b65;box-shadow:0 24px 70px #0005}.crumbs{color:#b6a5c8}h1{color:#fff}.intro,.directory p{color:#c8b8d8}.directory{border-color:#49305f}.directory a{background:#26133b;border-color:#54366f;color:#e1c8ff}.trust div{background:#241237;border-color:#49305f}.trust small{color:#b8a6ca}.eyebrow{background:#32184c;border-color:#633b85;color:#e1c1ff}footer a{color:#d6a2ff}}' +
 '@media(prefers-reduced-motion:reduce){*,*:before,*:after{scroll-behavior:auto!important;transition:none!important}}' +
 '</style></head><body><header><a class="brand" href="/"><img src="/locahome-mark.svg" alt=""><span>LocaHome<small>LOCATIONS & SÉJOURS AU MAROC</small></span></a><span class="top-note">Locations vérifiées par leurs hôtes</span></header>' +
 '<main><nav class="crumbs" aria-label="Fil d’Ariane">' + crumbHtml + '</nav>' +
 '<span class="eyebrow">LOCAHOME · MAROC</span><h1>' + esc(data.heading) + '</h1><p class="intro">' + esc(data.body) + '</p>' +
 '<a class="cta" href="' + data.cta + '">Voir les logements sur LocaHome <span aria-hidden="true">→</span></a>' +
 '<section class="directory"><h2>' + esc(data.directoryTitle) + '</h2><p>' + data.directoryContent + '</p></section>' +
 '<section class="trust" aria-label="Comment fonctionne LocaHome"><div><b>Choisissez votre séjour</b><small>Consultez les annonces et les équipements.</small></div><div><b>Vérifiez les disponibilités</b><small>Comparez les dates et les tarifs affichés.</small></div><div><b>Envoyez une demande</b><small>L’hôte confirme votre réservation.</small></div></section></main>' +
 '<footer><span>© LocaHome · Locations & séjours</span><a href="/">Retour à LocaHome</a></footer></body></html>'
}
const sitemap = new Set([baseUrl + '/'])
const names = Object.keys(cities)
for (const city of names) {
 const citySlug = slug(city)
 const cityUrl = baseUrl + '/villes/' + citySlug + '/'
 sitemap.add(cityUrl)
 const cityPath = path.join('public','villes',citySlug,'index.html')
 {
  const description = 'Découvrez les locations à ' + city + ', au Maroc. Explorez les quartiers, comparez les logements, les équipements et les tarifs sur LocaHome.'
  const areaLinks = links(cities[city], area => '/quartiers/' + citySlug + '/' + slug(area) + '/')
  await mkdir(path.dirname(cityPath),{recursive:true})
  await writeFile(cityPath,page({title:'Location à ' + city + ', Maroc | LocaHome',description,heading:'Location de logements à ' + city,body:'Découvrez les logements à louer à ' + city + ', au Maroc. Comparez les annonces, les équipements et les conditions de séjour. Choisissez un quartier et envoyez une demande de réservation ; chaque demande doit être confirmée par l’hôte.',canonical:cityUrl,cta:'/?city=' + encodeURIComponent(city),directoryTitle:'Explorer les quartiers de ' + city,directoryContent:areaLinks,city,items:cities[city]}))
 }
 for (const area of cities[city]) {
  const areaSlug = slug(area)
  const areaPath = path.join('public','quartiers',citySlug,areaSlug,'index.html')
  const areaUrl = baseUrl + '/quartiers/' + citySlug + '/' + areaSlug + '/'
  sitemap.add(areaUrl)
  await mkdir(path.dirname(areaPath),{recursive:true})
  const description = 'Location à ' + area + ', ' + city + ', Maroc. Découvrez les logements disponibles, comparez les tarifs et trouvez votre séjour avec LocaHome.'
  const otherAreas = links(cities[city].filter(x=>x!==area).slice(0,12), item => '/quartiers/' + citySlug + '/' + slug(item) + '/')
  await writeFile(areaPath,page({title:'Location à ' + area + ', ' + city + ' | LocaHome',description,heading:'Logements à louer à ' + area + ', ' + city,body:'Vous recherchez un logement à ' + area + ', dans la ville de ' + city + ' ? Parcourez les annonces LocaHome, vérifiez les équipements et les dates disponibles, puis envoyez une demande à l’hôte. Les tarifs et disponibilités sont ceux affichés sur chaque annonce.',canonical:areaUrl,cta:'/?city=' + encodeURIComponent(city) + '&neighborhood=' + encodeURIComponent(area),directoryTitle:'Autres quartiers à ' + city,directoryContent:otherAreas,city,area,items:cities[city].filter(x=>x!==area).slice(0,12)}))
 }
}
const urls = [...sitemap].sort()
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(url=>'  <url><loc>' + url + '</loc><changefreq>weekly</changefreq><priority>' + (url===baseUrl+'/'?'1.0':url.includes('/quartiers/')?'0.55':'0.8') + '</priority></url>').join('\n') + '\n</urlset>\n'
await writeFile(path.join('public','sitemap.xml'),xml)
console.log('Generated ' + names.length + ' city routes and ' + (urls.length-names.length-1) + ' neighborhood routes.')
