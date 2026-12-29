"use strict";

(() => {
  const about = $("#aboutWindow");
  const shortcut = $<HTMLButtonElement>("#aboutShortcut"),
    aboutTask = $<HTMLButtonElement>("#aboutTask");
  let aboutPosition: Point | null = null;

  function showAbout() {
    about.hidden = false;
    aboutTask.hidden = false;
    aboutTask.classList.add("running");
    setStart(false);
    fitAbout();
    document.dispatchEvent(new Event("about-show"));
  }
  function hideAbout() {
    about.hidden = true;
    aboutTask.hidden = true;
    aboutTask.classList.remove("running");
    document.dispatchEvent(new Event("about-hide"));
  }
  $<HTMLButtonElement>("#startAbout").onclick = showAbout;
  aboutTask.onclick = () => (about.classList.contains("front-window") ? hideAbout() : showAbout());
  $<HTMLButtonElement>("#closeAbout").onclick = $<HTMLButtonElement>("#okayAbout").onclick = hideAbout;

  function placeAbout(x: number, y: number) {
    const area = workArea(),
      b = bounds(about);
    aboutPosition = { x: clamp(x, 0, area.width - b.width), y: clamp(y, 0, area.height - b.height) };
    about.style.left = aboutPosition.x + "px";
    about.style.top = aboutPosition.y + "px";
    about.style.right = "auto";
  }
  function fitAbout() {
    if (about.hidden) {
      return;
    }
    const box = bounds(about),
      area = workArea();
    if (
      aboutPosition ||
      box.x < 0 ||
      box.y < 0 ||
      box.x + box.width > area.width ||
      box.y + box.height > area.height
    ) {
      placeAbout(aboutPosition?.x ?? box.x, aboutPosition?.y ?? box.y);
    }
  }
  bindDrag(
    $("#aboutTitlebar"),
    about,
    (e) => !(e.target as Element).closest<HTMLElement>("button"),
    (box, dx, dy) => placeAbout(box.x + dx, box.y + dy),
  );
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

  addEventListener("resize", fitAbout);
  document.addEventListener("about-request-open", showAbout);
  document.addEventListener("about-request-close", hideAbout);
})();
