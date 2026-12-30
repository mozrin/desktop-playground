"use strict";

(() => {
  const editor = $("#wordpadEditor");
  const status = $("#wordpadStatus");
  const key = "desktop-playground:wordpad";
  const formats = [...$("#wordpadWindow").querySelectorAll<HTMLButtonElement>("[data-format]")];
  const app = makeUtilityWindow("wordpad", "startWordpad", "wordpadTitlebar", "closeWordpad");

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
    $("#wordpadCount").textContent = countMessage(words, "{0} word", "{0} words");
  }
  let current: SandboxDocument | undefined;
  let dirty = false;
  document.addEventListener("sandbox-moved", event => {
    const move = (event as CustomEvent<SandboxMove>).detail;
    if (current && movedPath(current.name, move) !== current.name) {
      current.name = movedPath(current.name, move);
      status.textContent = (dirty ? translate("Unsaved changes") + " · " : "") + "S:\\" + current.name.replaceAll("/", "\\");
    }
  });

  function updateFile(file: SandboxDocument) {
    current = file;
    dirty = false;
    $("#wordpadCaption").textContent = drive.base(file.name) + " — WordPad";
    status.textContent = "S:\\" + file.name.replaceAll("/", "\\");
  }

  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      editor.replaceChildren(safeContent(saved).content);
      dirty = true;
      setMessage(status, "Draft restored. Save it to Sandbox (S:).");
    }
  } catch {
    setMessage(status, "Browser storage unavailable");
  }
  updateCount();

  document.addEventListener("language-change", updateCount);
  editor.oninput = () => {
    updateCount();
    dirty = true;
    setMessage(status, "Unsaved changes · Sandbox (S:)");
  };
  document.addEventListener("wordpad-open-file", event => {
    const file = (event as CustomEvent<SandboxDocument>).detail;
    if (dirty && !window.confirm(translate("Discard unsaved changes to this document?"))) {
      return;
    }
    editor.replaceChildren(safeContent(file.text).content);
    updateCount();
    updateFile(file);
    app.show();
  });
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
  $("#wordpadOpen").onclick = () => showExplorer();
  $("#wordpadSave").onclick = () => {
    try {
      const content = safeContent(editor.innerHTML).innerHTML;
      saveSandboxDocument("wordpad", content, current, file => {
        updateFile(file);
        if (localStorage.getItem(key) === content) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      setMessage(status, (error as Error).message);
    }
  };
  addEventListener("beforeunload", event => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  document.addEventListener("wordpad-show", () => editor.focus());
})();
