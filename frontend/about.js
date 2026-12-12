// About page: show the server's last real AI test
(async () => {
  const el = document.getElementById('liveStatus'); if (!el) return;
  const label = el.querySelector('span');
  try {
    const h = await (await fetch('/api/health')).json();
    const ok = h.agentsCheck?.ok === true;
    const mins = h.agentsCheck?.checkedAt ? Math.max(0, Math.round((Date.now() - Date.parse(h.agentsCheck.checkedAt)) / 60000)) : null;
    el.dataset.state = ok ? 'on' : 'off';
    label.textContent = ok
      ? `All 7 agents online — last real test answered by ${h.agentsCheck.answeredBy} ${mins ? `${mins} min ago` : 'just now'}.`
      : 'The agents are resting right now — please try again soon.';
  } catch { el.dataset.state = 'off'; label.textContent = 'Can’t reach the server right now.'; }
})();
