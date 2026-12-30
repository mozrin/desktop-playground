"use strict";

(() => {
  const about = $("#aboutWindow");
  const shortcut = $<HTMLButtonElement>("#aboutShortcut"),
    aboutTask = $<HTMLButtonElement>("#aboutTask");
  bindWindowGeometry(about, $("#aboutTitlebar"));

  function showAbout() {
    about.hidden = false;
    aboutTask.hidden = false;
    aboutTask.classList.add("running");
    setStart(false);
    fitWindow(about);
    document.dispatchEvent(new Event("about-show"));
  }
  function hideAbout() {
    about.hidden = true;
    aboutTask.hidden = true;
    aboutTask.classList.remove("running");
    document.dispatchEvent(new Event("about-hide"));
  }
  $<HTMLButtonElement>("#startAbout").onclick = showAbout;
  $(".release-name").onclick = showAbout;
  aboutTask.onclick = () => (about.classList.contains("front-window") ? hideAbout() : showAbout());
  $<HTMLButtonElement>("#closeAbout").onclick = $<HTMLButtonElement>("#okayAbout").onclick = hideAbout;

  let iconDragged = false;
  shortcut.addEventListener("pointerdown", () => {
    iconDragged = false;
  });
  bindDrag(
    shortcut,
    shortcut,
    () => true,
    (b, dx, dy) => {
      const area = workArea();
      shortcut.style.left = clamp(b.x + dx, 0, area.width - b.width) + "px";
      shortcut.style.top = clamp(b.y + dy, 0, area.height - b.height) + "px";
    },
    () => {
      iconDragged = true;
    },
  );
  shortcut.onclick = (e) => {
    if (e.detail === 0 || !iconDragged) {
      showAbout();
    }
    iconDragged = false;
  };

  document.addEventListener("about-request-open", showAbout);
  document.addEventListener("about-request-close", hideAbout);
})();
