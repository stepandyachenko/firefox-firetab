window.addEventListener("DOMContentLoaded", () => {
  const target = browser.runtime.getURL("newtab/newtab.html");
  if (location.href !== target) {
    window.open(target, "_blank");
    window.close();
  }
});