async function badge(on) {
  await chrome.action.setBadgeBackgroundColor({
    color: on ? "#007965" : "#636573",
  });
  await chrome.action.setBadgeText({ text: on ? "开" : "停" });
}
chrome.runtime.onInstalled.addListener(async () => {
  const { on = false } = await chrome.storage.local.get("on");
  await badge(on);
});
chrome.action.onClicked.addListener(async () => {
  const { on = false } = await chrome.storage.local.get("on");
  await chrome.storage.local.set({ on: !on });
  await badge(!on);
});
chrome.storage.onChanged.addListener((c) => {
  if (c.on) badge(c.on.newValue);
});
chrome.runtime.onStartup.addListener(async () =>
  badge((await chrome.storage.local.get("on")).on === true),
);
