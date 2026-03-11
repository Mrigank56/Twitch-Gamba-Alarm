document.addEventListener('DOMContentLoaded', () => {
  const toggleGamba = document.getElementById('toggle-gamba');
  const toggleBonus = document.getElementById('toggle-bonus');

  // Load existing settings
  chrome.storage.local.get({
    gambaEnabled: true,
    bonusEnabled: true
  }, (res) => {
    toggleGamba.checked = res.gambaEnabled;
    toggleBonus.checked = res.bonusEnabled;
  });

  // Save on change
  toggleGamba.addEventListener('change', (e) => {
    chrome.storage.local.set({ gambaEnabled: e.target.checked });
  });

  toggleBonus.addEventListener('change', (e) => {
    chrome.storage.local.set({ bonusEnabled: e.target.checked });
  });
});
