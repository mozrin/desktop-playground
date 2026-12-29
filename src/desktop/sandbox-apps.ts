"use strict";

const drive = createSandboxDrive({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
});
const notepad = createNotepad(drive);
const { render: refreshExplorer, show: showExplorer } = createSandboxExplorer(drive, notepad);
