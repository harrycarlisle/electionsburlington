// The same small file feeds the utility bar. Retain the two local guides on errors.
(() => {
  const grid = document.querySelector('.explore-band .pick-grid');
  if (!grid) return;
  const fallback = Array.from(grid.children);
  const part = (tag, text, style) => {
    const el=document.createElement(tag);
    if (style) el.className=style;
    el.textContent=text;
    return el;
  };
  function render(events) {
    const now=Date.now(), seen=new Set(), cards=[];
    for (const event of events) {
      if (Date.parse(event.end)<=now || Date.parse(event.verifiedAt)<now-36*3600000 || seen.has(event.feed)) continue;
      seen.add(event.feed);
      const card=part('a','','pick-card upcoming-pick');
      card.href='/explore/?event='+encodeURIComponent(event.id);
      card.append(part('span',event.dateLabel,'kicker'),part('h3',event.title),
        part('p',event.venue+(event.isFree===true?' · Free':''),'pick-hook'),
        part('p',event.booking || event.summary,'pick-hook'));
      cards.push(card);
      if (cards.length===2) break;
    }
    grid.replaceChildren(...cards,...fallback.slice(cards.length));
  }
  fetch('/data/calendar-highlights.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(data=>{
    if (!Array.isArray(data?.events)) return;
    render(data.events);
    setInterval(()=>render(data.events),60000);
    document.addEventListener('visibilitychange',()=>{if (!document.hidden) render(data.events)});
  }).catch(()=>{});
})();
