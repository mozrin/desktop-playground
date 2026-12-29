"use strict";

(() => {
  if (window.self !== window.top) {
    return;
  }
  const welcome = $<HTMLDialogElement>("#welcome");
  const key = "desktop-playground:welcome";
  try {
    if (sessionStorage.getItem(key)) {
      return;
    }
  } catch {
    // Visitors with disabled storage can still dismiss the introduction.
  }
  welcome.addEventListener("close", () => {
    try {
      sessionStorage.setItem(key, "seen");
    } catch {}
  });
  $("#enterDesktop").onclick = () => welcome.close();
  $("#welcomeContact").onclick = () => {
    welcome.close();
    document.dispatchEvent(new Event("contact-hiring"));
  };
  welcome.showModal();
})();
