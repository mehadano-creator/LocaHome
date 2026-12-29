import { useEffect, useMemo, useState } from 'react'

export function ListingEngagement({ listing, listings = [], onOpen }) {
  const [recentIds, setRecentIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem('locahome_recent_listings') || '[]').filter(x => typeof x === 'string').slice(0, 8) }
    catch { return [] }
  })
  const [shareMessage, setShareMessage] = useState('')
  useEffect(() => {
    if (!listing?.id) return
    setRecentIds(previous => {
      const next = [listing.id, ...previous.filter(id => id !== listing.id)].slice(0, 8)
      try { localStorage.setItem('locahome_recent_listings', JSON.stringify(next)) } catch {}
      return next
    })
  }, [listing?.id])
  const recent = useMemo(() => recentIds.filter(id => id !== listing?.id).map(id => listings.find(x => x.id === id)).filter(Boolean).slice(0, 4), [recentIds, listings, listing?.id])
  async function share() {
    const slug = String(listing.title || 'logement').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'logement'\n    const url = window.location.origin + '/annonce/' + slug + '-' + encodeURIComponent(listing.id)
    try {
      if (navigator.share) await navigator.share({ title: listing.title || 'Logement LocaHome', text: [listing.city, listing.country].filter(Boolean).join(', '), url })
      else { await navigator.clipboard.writeText(url); setShareMessage('Lien de l’annonce copié.') }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        try { await navigator.clipboard.writeText(url); setShareMessage('Lien de l’annonce copié.') }
        catch { setShareMessage(url) }
      }
    }
  }
  return <section className="listing-engagement">
    <button className="outline wide" type="button" onClick={share}>↗ Partager cette annonce</button>
    {shareMessage && <small role="status">{shareMessage}</small>}
    {recent.length > 0 && <div className="recent-listings"><h3>Consultés récemment</h3><div>{recent.map(item=><button type="button" key={item.id} onClick={()=>onOpen?.(item)}><b>{item.title}</b><span>{[item.city,item.country].filter(Boolean).join(', ')}</span><strong>{item.price_per_night ?? item.price_per_month ?? 'Prix sur demande'} {item.currency || 'MAD'}</strong></button>)}</div></div>}
  </section>
}

export function BookingCalendarButton({ booking }) {
  function download() {
    const date = value => String(value || '').replaceAll('-', '')
    const escape = value => String(value || '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r?\n/g, '\\n')
    const start = date(booking.check_in), end = date(booking.check_out)
    if (!/^\d{8}$/.test(start) || !/^\d{8}$/.test(end)) return
    const title = escape('LocaHome · ' + (booking.listings?.title || 'Réservation'))
    const description = escape('Réservation LocaHome · ' + (booking.listings?.city || '') + ' · Référence ' + booking.id)
    const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LocaHome//Booking Calendar//FR','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:' + booking.id + '@locahome.app','DTSTAMP:' + new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),
      'DTSTART;VALUE=DATE:' + start,'DTEND;VALUE=DATE:' + end,'SUMMARY:' + title,'DESCRIPTION:' + description,'END:VEVENT','END:VCALENDAR'].join('\r\n')
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'locahome-reservation-' + booking.id + '.ics'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
  }
  return <button type="button" className="outline" onClick={download}>＋ Ajouter au calendrier</button>
}
