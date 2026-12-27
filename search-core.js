(function (root) {
  'use strict';
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const styles = {
    culture: /museum|heritage|temple|palace|historic|culture|cultural|architecture|art gallery|movie set|cathedral|maori/,
    wildlife: /wildlife|whale|dolphin|safari|bird|gorilla|penguin|marine life/,
    food: /food|wine|vineyard|culinary|tasting|cooking|brewery/,
    nature: /nature|garden|waterfall|forest|lake|coast|beach|island|mountain|glacier|geothermal|scenery|park|cruise/,
    adventure: /adventure|hiking|hike|trek|kayak|rafting|bungy|bungee|zipline|diving|snorkel|cycling|climb/,
    wellness: /spa|wellness|hot spring|thermal bathing/,
    family: /family|disneyland|theme park|harry potter/
  };
  function categories(text) { const n = normalize(text); return Object.keys(styles).filter(k => styles[k].test(n)); }
  function near(a, b) {
    if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    if (a === b) return true;
    // One insertion, deletion, substitution or adjacent transposition.
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] === b[i]) continue;
      return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ||
        (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    }
    return false;
  }
  function search(entries, query, activity = 'all') {
    const q = normalize(query).slice(0, 200), tokens = q.split(' ').filter(Boolean);
    return entries.map(entry => {
      if (activity !== 'all' && !(entry.activities || []).includes(activity)) return null;
      const names = [entry.name, ...(entry.aliases || [])].map(normalize);
      const haystack = normalize([entry.name, ...(entry.aliases || []), entry.country, ...(entry.countryAliases || []), entry.city, entry.region, entry.description, ...(entry.activities || [])].join(' '));
      const words = haystack.split(' ');
      let fuzzy = false;
      if (!tokens.every(t => words.some(w => w === t || (t.length >= 3 && w.startsWith(t))) || (t.length >= 5 && words.some(w => near(t, w)) && (fuzzy = true)))) return null;
      const score = !q ? 0 : names.includes(q) ? 100 : names.some(n => n.startsWith(q)) ? 80 : names.some(n => n.includes(q)) ? 60 : fuzzy ? 10 : 30;
      return { ...entry, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score || (a.type === 'attraction' ? 0 : 1) - (b.type === 'attraction' ? 0 : 1) || a.name.localeCompare(b.name));
  }
  function experienceUrl(entry, activity = 'all') {
    if (entry.bookingUrl) {
      const booking = new URL(entry.bookingUrl);
      if (booking.protocol !== 'https:' || booking.hostname !== 'www.getyourguide.com' || !/-t\d+\//.test(booking.pathname)) throw new Error('Invalid experience booking URL');
      booking.searchParams.set('partner_id','MYN4RIJ');booking.searchParams.set('cmp','tiptoe_search');
      booking.searchParams.set('utm_medium','travel_agent');booking.searchParams.set('travel_agent','1');return booking.href;
    }
    const terms = [entry.name, entry.city, entry.country].filter(Boolean).filter((value, i, all) => all.findIndex(other => normalize(other) === normalize(value)) === i);
    const activityQuery = { culture: 'culture heritage tours', wildlife: 'wildlife tours', food: 'food wine tours', nature: 'nature tours', adventure: 'adventure activities', wellness: 'spa wellness', family: 'family activities', city: 'city walking tours', scenic: 'scenic train cruises sightseeing journeys' };
    if (entry.type !== 'attraction' && activityQuery[activity]) terms.push(activityQuery[activity]);
    const url = new URL('https://www.getyourguide.com/s/');
    url.search = new URLSearchParams({ q: terms.join(' '), partner_id: 'MYN4RIJ', cmp: 'tiptoe_search', utm_medium: 'travel_agent', travel_agent: '1' });
    return url.href;
  }
  const api = { normalize, categories, search, experienceUrl };
  if (typeof module !== 'undefined') module.exports = api;
  root.TiptoeSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
