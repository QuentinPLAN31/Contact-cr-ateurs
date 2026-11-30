const s = document.getElementById('s'), o = document.getElementById('o');
chrome.storage.local.get(['appOrigin', 'lastPost'], ({ appOrigin, lastPost }) => {
  if (!appOrigin) { s.textContent = 'Ouvre ton dashboard CreatorFlow une fois pour le relier.'; o.style.display = 'none'; return; }
  o.onclick = () => chrome.tabs.create({ url: appOrigin + '/scraper' });
  if (lastPost) {
    const d = new Date(lastPost.t).toLocaleTimeString('fr-FR');
    s.textContent = lastPost.ok ? 'Dernier envoi au dashboard OK (' + d + ').' : 'Dernier envoi en échec (' + d + ') : ' + lastPost.error;
  }
});
