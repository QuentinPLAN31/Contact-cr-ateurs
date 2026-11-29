const s = document.getElementById('s'), o = document.getElementById('o');
chrome.storage.local.get('appOrigin', ({ appOrigin }) => {
  if (!appOrigin) { s.textContent = 'Ouvre ton dashboard CreatorFlow une fois pour le relier.'; o.style.display = 'none'; return; }
  o.onclick = () => chrome.tabs.create({ url: appOrigin + '/scraper' });
});
