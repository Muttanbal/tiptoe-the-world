(function () {
  // Reuse one destination search on guides, attractions, journal and older layouts.
  let form = document.getElementById('quickSearchForm');
  const mapForm = document.getElementById('map-search-form');
  if (!form && mapForm) {
    form = mapForm;form.id = 'quickSearchForm';
    document.getElementById('map-search-input').id = 'quickDestInput';
  }
  let host;
  if (!form) {
    host = document.createElement('section');host.className = 'site-search';host.setAttribute('aria-label','Search destinations and attractions');
    host.innerHTML = '<form id="quickSearchForm" role="search"><label for="quickDestInput">Search destinations and attractions<input id="quickDestInput" type="search" maxlength="200" placeholder="City, country or attraction"></label><label for="quickMoodSelect">Travel style<select id="quickMoodSelect"></select></label><button type="submit">Find experiences</button></form>';
    const main = document.querySelector('main');
    if (main) main.before(host);else document.body.append(host);
    form = document.getElementById('quickSearchForm');
  } else host = form.parentElement;
  if (!document.getElementById('quickMoodSelect')) {
    const label = document.createElement('label');label.textContent = 'Travel style';label.htmlFor = 'quickMoodSelect';
    const select = document.createElement('select');select.id = 'quickMoodSelect';label.append(select);form.append(label);
  }
  const select = document.getElementById('quickMoodSelect');
  {
    for (const [value,text] of [['all','All Travel Styles'],['culture','Culture & Heritage'],['wildlife','Ethical Wildlife'],['food','Food & Drink'],['nature','Slow Nature'],['adventure','Active Adventure'],['wellness','Wellness & Spas'],['family','Family Activities'],['city','Off-Beat City Trips'],['scenic','Scenic Journeys']]) {
      if([...select.options].some(option=>option.value===value))continue;
      const option = document.createElement('option');option.value=value;option.textContent=text;select.append(option);
    }
  }
  if (!document.getElementById('directorySearchResults')) {
    const suggestions=document.createElement('div');suggestions.id='directorySearchResults';suggestions.className='hidden';suggestions.setAttribute('aria-live','polite');host.append(suggestions);
  }
  if (!document.getElementById('search-results')) {
    const results=document.createElement('section');results.id='search-results';results.hidden=true;results.setAttribute('aria-labelledby','search-heading');
    results.innerHTML='<h2 id="search-heading">Destinations &amp; attractions</h2><p id="search-status" role="status" aria-live="polite"></p><button id="clear-search" type="button">Clear search and filters</button><div id="search-result-list"></div><button id="search-more" hidden type="button">Show more</button>';
    host.after(results);
  }
})();
