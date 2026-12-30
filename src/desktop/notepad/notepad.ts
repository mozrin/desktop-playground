"use strict";

function createNotepad(drive: ReturnType<typeof createSandboxDrive>) {
  const note = $("#notepadWindow"),
    editor = $<HTMLTextAreaElement>("#noteText");
  const saveDialog = $<HTMLDialogElement>("#noteSaveDialog"),
    discardDialog = $<HTMLDialogElement>("#noteDiscardDialog");
  const folderChoice = $<HTMLSelectElement>("#noteFolder");
  const filename = $<HTMLInputElement>("#noteFilename"),
    saveMessage = $("#noteSaveMessage"),
    saveButton = $<HTMLButtonElement>("#confirmNoteSave");
  let currentName: string | null = null,
    suggestedFolder = "",
    savedText = "",
    overwrite: SandboxFile | null = null,
    pending: (() => void) | null = null;
  const dirty = () => editor.value !== savedText;
  document.addEventListener("sandbox-moved", event => {
    const move = (event as CustomEvent<SandboxMove>).detail;
    suggestedFolder = movedPath(suggestedFolder, move);
    if (currentName && movedPath(currentName, move) !== currentName) {
      currentName = movedPath(currentName, move);
      status((dirty() ? translate("Unsaved changes") + " · " : "") + location(currentName));
    }
  });
  function noteTitle() {
    $("#noteCaption").textContent =
      (dirty() ? "* " : "") + (currentName ? drive.base(currentName) : translate("Untitled")) + " — " + translate("Notepad");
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
    status(currentName ? location(currentName) : translate("Unsaved · Sandbox (S:)"));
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
          refreshExplorer();
          setMessage($("#explorerStatus"), "That file is no longer in the sandbox.");
        }
      } catch (err) {
        setMessage($("#explorerStatus"), (err as Error).message);
      }
    });
  }
  const noteApp = makeUtilityWindow("notepad", "startNotepad", "noteTitlebar", "closeNote", (hide) =>
    guard(() => {
      currentName = null;
      suggestedFolder = "";
      savedText = "";
      editor.value = "";
      noteTitle();
      status(translate("Unsaved · Sandbox (S:)"));
      hide();
    }),
  );
  function saveSucceeded(file: SandboxFile) {
    currentName = file.name;
    savedText = editor.value;
    suggestedFolder = drive.parentOf(file.name);
    noteTitle();
    status(translate("Saved") + " · " + location(file.name));
    refreshExplorer();
  }
  function showSaveAs() {
    overwrite = null;
    filename.value = currentName ? drive.base(currentName) : "";
    saveMessage.textContent = "";
    setMessage(saveButton, "Save");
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
          translate("A file named {0} already exists here. Replace it?", drive.base(overwrite.name));
        setMessage(saveButton, "Replace file");
        return;
      }
      saveDialog.close();
      saveSucceeded(result.file);
    } catch (err) {
      setMessage(saveMessage, (err as Error).message);
    }
  };
  folderChoice.onchange = filename.oninput = () => {
    overwrite = null;
    saveMessage.textContent = "";
    setMessage(saveButton, "Save");
  };
  $<HTMLButtonElement>("#cancelNoteSave").onclick = () => saveDialog.close();
  $<HTMLButtonElement>("#saveNote").onclick = saveCurrent;
  $<HTMLButtonElement>("#saveNoteAs").onclick = showSaveAs;
  $<HTMLButtonElement>("#newNote").onclick = () => guard(() => load(null));
  $<HTMLButtonElement>("#openNoteBrowser").onclick = () => showExplorer();
  function updateNote() {
    noteTitle();
    status(
      dirty()
        ? translate("Unsaved changes · Sandbox (S:)")
        : currentName
          ? location(currentName)
          : translate("Unsaved · Sandbox (S:)"),
    );
  }
  editor.addEventListener("input", updateNote);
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
  addEventListener("beforeunload", (e) => {
    if (dirty()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  document.addEventListener("language-change", updateNote);
  return {
    openFile,
    newNote: (folder: string) => guard(() => load(null, folder)),
  };
}
