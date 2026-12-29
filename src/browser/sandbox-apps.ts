"use strict";

function makeUtilityWindow(
  id: string,
  startId: string,
  titleId: string,
  closeId: string,
  onClose?: ((hide: () => void) => void) | null,
  onShow?: () => void,
) {
  const win = $("#" + id + "Window"),
    task = $("#" + id + "Task"),
    icon = $("#" + id + "Shortcut");
  let position: Point | null = null,
    iconDragged = false;
  function move(x: number, y: number) {
    const box = bounds(win),
      area = workArea();
    position = { x: clamp(x, 0, area.width - box.width), y: clamp(y, 0, area.height - box.height) };
    win.style.left = position.x + "px";
    win.style.top = position.y + "px";
    win.style.right = "auto";
  }
  function fit() {
    if (!win.hidden) {
      const b = bounds(win);
      move(position?.x ?? b.x, position?.y ?? b.y);
    }
  }
  function show() {
    win.hidden = false;
    task.hidden = false;
    task.classList.add("running");
    setStart(false);
    fit();
    onShow?.();
    document.dispatchEvent(new Event(id + "-show"));
  }
  function hide() {
    win.hidden = true;
    task.hidden = true;
    task.classList.remove("running");
    document.dispatchEvent(new Event(id + "-hide"));
  }
  function close() {
    if (onClose) {
      onClose(hide);
    } else {
      hide();
    }
  }
  function toggle() {
    if (win.classList.contains("front-window")) {
      hide();
    } else {
      show();
    }
  }
  addEventListener("resize", fit);
  bindDrag(
    $("#" + titleId),
    win,
    (e) => !(e.target as Element).closest<HTMLElement>("button"),
    (box, dx, dy) => move(box.x + dx, box.y + dy),
  );
  icon.addEventListener("pointerdown", () => {
    iconDragged = false;
  });
  bindDrag(
    icon,
    icon,
    () => true,
    (box, dx, dy) => {
      const area = workArea();
      icon.style.right = "auto";
      icon.style.left = clamp(box.x + dx, 0, area.width - box.width) + "px";
      icon.style.top = clamp(box.y + dy, 0, area.height - box.height) + "px";
    },
    () => {
      iconDragged = true;
    },
  );
  icon.onclick = (e) => {
    if (e.detail === 0 || !iconDragged) {
      show();
    }
    iconDragged = false;
  };
  $("#" + startId).onclick = show;
  $("#" + closeId).onclick = close;
  task.onclick = toggle;
  document.addEventListener(id + "-request-open", show);
  document.addEventListener(id + "-request-close", close);
  return { show };
}

(() => {
  const note = $("#notepadWindow"),
    explorer = $("#explorerWindow"),
    editor = $<HTMLTextAreaElement>("#noteText");
  const saveDialog = $<HTMLDialogElement>("#noteSaveDialog"),
    discardDialog = $<HTMLDialogElement>("#noteDiscardDialog");
  const folderChoice = $<HTMLSelectElement>("#noteFolder");
  const filename = $<HTMLInputElement>("#noteFilename"),
    saveMessage = $("#noteSaveMessage"),
    saveButton = $<HTMLButtonElement>("#confirmNoteSave");
  const drive = createSandboxDrive({
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  });
  const sandboxKey = "desktop-playground:sandbox-v1";
  let currentName: string | null = null,
    suggestedFolder = "",
    savedText = "",
    overwrite: Note | null = null,
    pending: (() => void) | null = null;
  const dirty = () => editor.value !== savedText;
  function noteTitle() {
    $("#noteCaption").textContent =
      (dirty() ? "* " : "") + (currentName ? drive.base(currentName) : "Untitled") + " — Notepad";
  }
  function status(msg: string) {
    $("#noteStatus").textContent = msg;
  }
  function location(path: string) {
    return "S:\\" + path.replaceAll("/", "\\");
  }
  function load(file: Note | null, folder = "") {
    suggestedFolder = file ? drive.parentOf(file.name) : folder;
    currentName = file?.name ?? null;
    editor.value = file?.text ?? "";
    savedText = editor.value;
    noteTitle();
    status(currentName ? location(currentName) : "Unsaved · Sandbox (S:)");
    noteApp.show();
    editor.focus({ preventScroll: true });
  }
  function guard(action: () => void) {
    if (!dirty()) {
      action();
      return;
    }
    if (discardDialog.open) {
      return;
    }
    pending = action;
    discardDialog.returnValue = "keep";
    discardDialog.showModal();
  }
  discardDialog.addEventListener("close", () => {
    const action = pending;
    pending = null;
    if (discardDialog.returnValue === "discard") {
      action?.();
    }
  });
  function openFile(name: string) {
    if (currentName === name) {
      noteApp.show();
      editor.focus({ preventScroll: true });
      return;
    }
    guard(() => {
      try {
        const fresh = drive.open(name);
        if (fresh) {
          load(fresh);
        } else {
          explorerUI.render();
          $("#explorerStatus").textContent = "That file is no longer in the sandbox.";
        }
      } catch (err) {
        $("#explorerStatus").textContent = (err as Error).message;
      }
    });
  }
  const explorerUI = createSandboxExplorer(drive, {
    openFile,
    newNote: (folder) => guard(() => load(null, folder)),
  });
  const noteApp = makeUtilityWindow("notepad", "startNotepad", "noteTitlebar", "closeNote", (hide) =>
    guard(() => {
      currentName = null;
      suggestedFolder = "";
      savedText = "";
      editor.value = "";
      noteTitle();
      status("Unsaved · Sandbox (S:)");
      hide();
    }),
  );
  const explorerApp = makeUtilityWindow(
    "explorer",
    "startExplorer",
    "explorerTitlebar",
    "closeExplorer",
    null,
    explorerUI.render,
  );
  function saveSucceeded(file: Note) {
    currentName = file.name;
    savedText = editor.value;
    suggestedFolder = drive.parentOf(file.name);
    noteTitle();
    status("Saved · " + location(file.name));
    explorerUI.render();
  }
  function showSaveAs() {
    overwrite = null;
    filename.value = currentName ? drive.base(currentName) : "";
    saveMessage.textContent = "";
    saveButton.textContent = "Save";
    try {
      folderChoice.replaceChildren(new Option("Sandbox (S:)", ""));
      for (const path of drive.folders()) {
        folderChoice.add(new Option(location(path), path));
      }
      folderChoice.value = suggestedFolder;
    } catch (err) {
      status((err as Error).message);
      return;
    }
    saveDialog.showModal();
    filename.select();
  }
  function saveCurrent() {
    if (!currentName) {
      return showSaveAs();
    }
    try {
      const result = drive.save(
        drive.base(currentName),
        editor.value,
        savedText,
        drive.parentOf(currentName),
      );
      if (result.conflict) {
        showSaveAs();
        saveMessage.textContent =
          "This file changed in another tab. Save under a new name, or confirm replacement.";
      } else {
        saveSucceeded(result.file);
      }
    } catch (err) {
      status((err as Error).message);
    }
  }
  $<HTMLFormElement>("#noteSaveForm").onsubmit = (e) => {
    e.preventDefault();
    try {
      const name = drive.validateName(filename.value);
      const folder = folderChoice.value;
      const destination = folder ? folder + "/" + name : name;
      const expected =
        overwrite && overwrite.name.toLowerCase() === destination.toLowerCase() ? overwrite.text : null;
      const result = drive.save(name, editor.value, expected, folder);
      if (result.conflict) {
        overwrite = result.conflict;
        saveMessage.textContent =
          "A file named " + drive.base(overwrite.name) + " already exists here. Replace it?";
        saveButton.textContent = "Replace file";
        return;
      }
      saveDialog.close();
      saveSucceeded(result.file);
    } catch (err) {
      saveMessage.textContent = (err as Error).message;
    }
  };
  folderChoice.onchange = filename.oninput = () => {
    overwrite = null;
    saveMessage.textContent = "";
    saveButton.textContent = "Save";
  };
  $<HTMLButtonElement>("#cancelNoteSave").onclick = () => saveDialog.close();
  $<HTMLButtonElement>("#saveNote").onclick = saveCurrent;
  $<HTMLButtonElement>("#saveNoteAs").onclick = showSaveAs;
  $<HTMLButtonElement>("#newNote").onclick = () => guard(() => load(null));
  $<HTMLButtonElement>("#openNoteBrowser").onclick = explorerApp.show;
  editor.addEventListener("input", () => {
    noteTitle();
    status(
      dirty()
        ? "Unsaved changes · Sandbox (S:)"
        : currentName
          ? location(currentName)
          : "Unsaved · Sandbox (S:)",
    );
  });
  note.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "s") {
      return;
    }
    e.preventDefault();
    if (e.shiftKey) {
      showSaveAs();
    } else {
      saveCurrent();
    }
  });
  addEventListener("storage", (e) => {
    if ((e.key === sandboxKey || e.key === null) && !explorer.hidden) {
      explorerUI.render();
    }
  });
  addEventListener("beforeunload", (e) => {
    if (dirty()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
})();
