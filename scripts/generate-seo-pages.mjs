import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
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
 return '<!doctype html>\n<html lang="fr"><head>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="theme-color" content="#160b25"><title>' + esc(data.title) + '</title>\n<meta name="description" content="' + esc(data.description) + '"><link rel="canonical" href="' + data.canonical + '">\n<meta property="og:title" content="' + esc(data.title) + '"><meta property="og:description" content="' + esc(data.description) + '"><meta property="og:type" content="website"><meta property="og:locale" content="fr_MA">\n<meta name="twitter:card" content="summary"><meta name="twitter:title" content="' + esc(data.title) + '"><meta name="twitter:description" content="' + esc(data.description) + '">\n<link rel="icon" href="/locahome-mark.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest">\n<style>:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;padding:24px;background:#09050f;color:#f8f5fc;font-family:Inter,Arial,sans-serif}main{max-width:980px;margin:5vh auto;padding:clamp(22px,5vw,48px);background:linear-gradient(145deg,#1b1028,#100819);border:1px solid #49305f;border-radius:24px;box-shadow:0 20px 70px #0008}small{color:#d0a4ff;font-weight:800;letter-spacing:1.5px}h1{font-size:clamp(30px,5vw,48px);letter-spacing:-1.5px;margin:14px 0}p{line-height:1.8;color:#c5b7d3}.cta{display:inline-block;margin:14px 0 24px;padding:14px 20px;background:linear-gradient(110deg,#7625d9,#a13cff);color:#fff;text-decoration:none;border-radius:12px;font-weight:800}.directory{border-top:1px solid #49305f;padding-top:20px;margin-top:20px}.directory a{color:#d4aaff;display:inline-block;margin:8px 10px 8px 0;text-decoration:none}.directory a:hover{text-decoration:underline}.note{font-size:12px;color:#a997ba}</style></head>\n<body><main><small>LOCAHOME · MAROC</small><h1>' + esc(data.heading) + '</h1><p>' + esc(data.body) + '</p><a class="cta" href="' + data.cta + '">Voir les logements sur LocaHome</a><section class="directory"><b>' + esc(data.directoryTitle) + '</b><p>' + data.directoryContent + '</p></section><p class="note">LocaHome by Adano Meh · Les disponibilités et tarifs sont indiqués sur chaque annonce et confirmés par l’hôte.</p></main></body></html>'
}
const sitemap = new Set([baseUrl + '/'])
const names = Object.keys(cities)
for (const city of names) {
 const citySlug = slug(city)
 const cityUrl = baseUrl + '/villes/' + citySlug + '/'
 sitemap.add(cityUrl)
 const cityPath = path.join('public','villes',citySlug,'index.html')
 if (!existsSync(cityPath)) {
  const description = 'Découvrez les locations à ' + city + ', au Maroc. Explorez les quartiers, comparez les logements, les équipements et les tarifs sur LocaHome.'
  const areaLinks = links(cities[city], area => '/quartiers/' + citySlug + '/' + slug(area) + '/')
  await mkdir(path.dirname(cityPath),{recursive:true})
  await writeFile(cityPath,page({title:'Location à ' + city + ', Maroc | LocaHome',description,heading:'Location de logements à ' + city,body:'Découvrez les logements à louer à ' + city + ', au Maroc. Comparez les annonces, les équipements et les conditions de séjour. Choisissez un quartier et envoyez une demande de réservation ; chaque demande doit être confirmée par l’hôte.',canonical:cityUrl,cta:'/?city=' + encodeURIComponent(city),directoryTitle:'Explorer les quartiers de ' + city,directoryContent:areaLinks}))
 }
 for (const area of cities[city]) {
  const areaSlug = slug(area)
  const areaPath = path.join('public','quartiers',citySlug,areaSlug,'index.html')
  const areaUrl = baseUrl + '/quartiers/' + citySlug + '/' + areaSlug + '/'
  sitemap.add(areaUrl)
  await mkdir(path.dirname(areaPath),{recursive:true})
  const description = 'Location à ' + area + ', ' + city + ', Maroc. Découvrez les logements disponibles, comparez les tarifs et trouvez votre séjour avec LocaHome.'
  const otherAreas = links(cities[city].filter(x=>x!==area).slice(0,12), item => '/quartiers/' + citySlug + '/' + slug(item) + '/')
  await writeFile(areaPath,page({title:'Location à ' + area + ', ' + city + ' | LocaHome',description,heading:'Logements à louer à ' + area + ', ' + city,body:'Vous recherchez un logement à ' + area + ', dans la ville de ' + city + ' ? Parcourez les annonces LocaHome, vérifiez les équipements et les dates disponibles, puis envoyez une demande à l’hôte. Les tarifs et disponibilités sont ceux affichés sur chaque annonce.',canonical:areaUrl,cta:'/?city=' + encodeURIComponent(city) + '&neighborhood=' + encodeURIComponent(area),directoryTitle:'Autres quartiers à ' + city,directoryContent:otherAreas}))
 }
}
const urls = [...sitemap].sort()
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(url=>'  <url><loc>' + url + '</loc><changefreq>weekly</changefreq><priority>' + (url===baseUrl+'/'?'1.0':url.includes('/quartiers/')?'0.55':'0.8') + '</priority></url>').join('\n') + '\n</urlset>\n'
await writeFile(path.join('public','sitemap.xml'),xml)
console.log('Generated ' + names.length + ' city routes and ' + (urls.length-names.length-1) + ' neighborhood routes.')
