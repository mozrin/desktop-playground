"use strict";

(() => {
  const editor = $("#wordpadEditor");
  const status = $("#wordpadStatus");
  const key = "desktop-playground:wordpad";
  const formats = [...$("#wordpadWindow").querySelectorAll<HTMLButtonElement>("[data-format]")];
  makeUtilityWindow("wordpad", "startWordpad", "wordpadTitlebar", "closeWordpad");

  function safeContent(html: string) {
    const template = document.createElement("template");
    template.innerHTML = html;
    const allowed = new Set(["B", "STRONG", "I", "EM", "U", "DIV", "P", "BR", "UL", "LI"]);
    for (const element of template.content.querySelectorAll("*")) {
      if (!allowed.has(element.tagName)) {
        element.replaceWith(...element.childNodes);
      } else {
        for (const attr of [...element.attributes]) {
          element.removeAttribute(attr.name);
        }
      }
    }
    return template;
  }

  function updateCount() {
    const words = editor.innerText.trim().split(/\s+/).filter(Boolean).length;
    $("#wordpadCount").textContent = words + (words === 1 ? " word" : " words");
  }
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      editor.replaceChildren(safeContent(saved).content);
      status.textContent = "Draft restored";
    }
  } catch {
    status.textContent = "Browser storage unavailable";
  }
  updateCount();

  editor.oninput = () => {
    updateCount();
    try {
      localStorage.setItem(key, safeContent(editor.innerHTML).innerHTML);
      status.textContent = "Draft saved in this browser";
    } catch {
      status.textContent = "Save HTML to keep your work";
    }
  };
  editor.onpaste = (event) => {
    event.preventDefault();
    document.execCommand("insertText", false, event.clipboardData?.getData("text/plain") ?? "");
  };
  editor.ondrop = (event) => event.preventDefault();

  function updateButtons() {
    if (!editor.contains(window.getSelection()?.anchorNode ?? null)) {
      return;
    }
    for (const button of formats) {
      if (button.dataset.format !== "undo") {
        button.setAttribute("aria-pressed", String(document.queryCommandState(button.dataset.format!)));
      }
    }
  }
  document.addEventListener("selectionchange", updateButtons);
  for (const button of formats) {
    button.onpointerdown = (event) => event.preventDefault();
    button.onclick = () => {
      editor.focus();
      document.execCommand(button.dataset.format!);
      updateButtons();
    };
  }
  $("#wordpadSave").onclick = () => {
    const content = safeContent(editor.innerHTML).innerHTML;
    const html = '<!doctype html><html lang="en"><meta charset="utf-8"><title>WordPad document</title><body>' +
      content + "</body></html>";
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "WordPad document.html";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  document.addEventListener("wordpad-show", () => editor.focus());
})();
