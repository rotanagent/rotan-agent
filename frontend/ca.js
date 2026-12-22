// Copy the official $ROTAN contract address
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.ca-copy'); if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.ca); b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy CA'; }, 1400); } catch {}
});
