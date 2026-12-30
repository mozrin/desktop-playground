"use strict";

const drive = createSandboxDrive({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
const notepad = createNotepad(drive);
const { render: refreshExplorer, show: showExplorer } = createSandboxExplorer(drive, {
  newNote: notepad.newNote,
  openFile(name) {
    try {
      const file = drive.openDocument(name);
      if (file) {
        document.dispatchEvent(new CustomEvent(file.kind + "-open-file", { detail: file }));
      } else {
        notepad.openFile(name);
      }
    } catch (error) {
      setMessage($("#explorerStatus"), (error as Error).message);
    }
  },
});

function saveSandboxDocument(
  kind: SandboxDocument["kind"],
  text: string,
  current: SandboxDocument | undefined,
  saved: (file: SandboxDocument) => void,
) {
  const dialog = $<HTMLDialogElement>("#documentSaveDialog");
  const form = $<HTMLFormElement>("#documentSaveForm");
  const folder = $<HTMLSelectElement>("#documentFolder");
  const name = $<HTMLInputElement>("#documentName");
  const message = $("#documentSaveMessage");
  const confirm = $("#documentConfirm");
  let replace: SandboxFile | undefined;
  folder.replaceChildren(new Option("Sandbox (S:)", ""));
  for (const path of drive.folders()) {
    folder.add(new Option("S:\\" + path.replaceAll("/", "\\"), path));
  }
  folder.value = current ? drive.parentOf(current.name) : "";
  name.value = current ? drive.base(current.name) : "";
  name.placeholder = kind === "paint" ? "Drawing.png" : "Document.html";
  function reset() {
    replace = undefined;
    message.textContent = "";
    setMessage(confirm, "Save");
  }
  reset();
  name.oninput = folder.onchange = reset;
  $("#documentCancel").onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    try {
      const filename = drive.validateName(name.value, false, kind);
      const path = folder.value ? folder.value + "/" + filename : filename;
      const previous = replace ?? current;
      const expected = previous?.name.toLowerCase() === path.toLowerCase() ? previous.text : null;
      const result = drive.save(filename, text, expected, folder.value, kind);
      if (result.conflict) {
        replace = result.conflict;
        setMessage(message, "Replace {0} in this folder?", drive.base(replace.name));
        setMessage(confirm, "Replace file");
        return;
      }
      if (result.file.kind === kind) {
        dialog.close();
        saved(result.file);
        refreshExplorer();
      }
    } catch (error) {
      setMessage(message, (error as Error).message);
    }
  };
  dialog.showModal();
  name.select();
}
