"use strict";

type Note = { name: string; text: string; kind?: never };
type SandboxDocument = { name: string; text: string; kind: "paint" | "wordpad" };
type SandboxFile = Note | SandboxDocument;
type SandboxEntry = SandboxFile | { kind: "folder"; name: string };
type SandboxMove = { from: string; to: string };

const sandboxKey = "desktop-playground:sandbox-v1";

function movedPath(path: string, move: SandboxMove) {
  if (path === move.from || path.startsWith(move.from + "/")) {
    return move.to + path.slice(move.from.length);
  }
  return path;
}

function createSandboxDrive(
  storage: Pick<Storage, "getItem" | "setItem">,
  key = sandboxKey,
) {
  const lower = (x: string) => x.toLowerCase();
  const base = (path: string) => path.split("/").at(-1)!;
  const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
  const find = (rows: SandboxEntry[], path: string) => rows.findIndex((x) => lower(x.name) === lower(path));
  const error = "The sandbox could not be read. Existing data has not been changed.";
  function validateName(input: string, folder = false, kind?: SandboxDocument["kind"]) {
    let name = input.trim().normalize("NFC");
    if (!name || /[<>:"/\\|?*\x00-\x1f]/u.test(name) || /[. ]$/.test(name)) {
      throw new Error("Use a name without slashes, special characters, or a trailing dot.");
    }
    const extension = kind === "paint" ? ".png" : kind === "wordpad" ? ".html" : ".txt";
    if (!folder && !lower(name).endsWith(extension)) {
      name += extension;
    }
    if (
      name.length > 80 ||
      /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name) ||
      (!folder && lower(name) === extension)
    ) {
      throw new Error("Choose a different name, up to 80 characters.");
    }
    return name;
  }
  function readAll(): SandboxEntry[] {
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      throw new Error("This browser isn’t allowing access to the sandbox.");
    }
    if (raw === null) {
      return [];
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(error);
    }
    if (
      !Array.isArray(data) ||
      data.some(
        (x) => !x || typeof x.name !== "string" || (x.kind !== "folder" && typeof x.text !== "string"),
      )
    ) {
      throw new Error(error);
    }
    return data;
  }
  function put(rows: SandboxEntry[], message: string) {
    try {
      storage.setItem(key, JSON.stringify(rows));
    } catch {
      throw new Error(translate(message) + " " + translate("Browser storage may be full or disabled."));
    }
  }
  function folderPath(rows: SandboxEntry[], parent: string) {
    if (!parent) {
      return "";
    }
    const row = rows[find(rows, parent)];
    if (row?.kind !== "folder") {
      throw new Error("That folder does not exist.");
    }
    return row.name;
  }
  const sort = (rows: SandboxEntry[]) =>
    rows.sort((a, b) => a.name.localeCompare(b.name, language, { sensitivity: "base" }));
  return {
    base,
    parentOf,
    validateName,
    list: () => sort(readAll().filter((x) => x.kind !== "folder")),
    folders: () => sort(readAll().filter((x) => x.kind === "folder")).map((x) => x.name),
    children(parent: string) {
      const rows = readAll(),
        path = folderPath(rows, parent);
      return sort(rows.filter((x) => parentOf(x.name) === path));
    },
    openDocument(name: string) {
      const rows = readAll();
      const row = rows[find(rows, name)];
      return row?.kind === "paint" || row?.kind === "wordpad" ? row : null;
    },
    open(name: string) {
      const rows = readAll(),
        row = rows[find(rows, name)];
      return row && !row.kind ? row : null;
    },
    moveEntry(source: string, destination: string): SandboxMove {
      const rows = readAll();
      const entry = rows[find(rows, source)];
      if (!entry) {
        throw new Error("This item is no longer in the folder.");
      }
      const folder = folderPath(rows, destination);
      const name = base(entry.name);
      if (folder === entry.name || folder.startsWith(entry.name + "/")) {
        throw new Error("A folder can’t move into itself or one of its subfolders.");
      }
      const to = folder ? folder + "/" + name : name;
      if (lower(to) === lower(entry.name)) {
        throw new Error("This item is already in that folder.");
      }
      if (find(rows, to) >= 0) {
        throw new Error(translate("The destination already contains {0}.", name));
      }
      const move = { from: entry.name, to };
      const updated = rows.map(row => {
        const path = movedPath(row.name, move);
        if (path === row.name) {
          return row;
        }
        if (row.kind === "folder" && path.split("/").length > 32) {
          throw new Error("The sandbox supports up to 32 nested folders.");
        }
        return { ...row, name: path };
      });
      put(updated, "The item couldn’t be moved.");
      return move;
    },
    makeFolder(input: string, parent = "") {
      const rows = readAll(),
        path = folderPath(rows, parent),
        leaf = validateName(input, true);
      const name = path ? path + "/" + leaf : leaf;
      if (find(rows, name) >= 0) {
        throw new Error("That name is already in use in this folder.");
      }
      if (name.split("/").length > 32) {
        throw new Error("The sandbox supports up to 32 nested folders.");
      }
      rows.push({ kind: "folder", name });
      put(rows, "The folder couldn’t be created.");
      return name;
    },
    save(input: string, text: string, expected: string | null = null, parent = "", kind?: SandboxDocument["kind"]) {
      const rows = readAll(),
        path = folderPath(rows, parent),
        leaf = validateName(input, false, kind);
      const name = path ? path + "/" + leaf : leaf,
        i = find(rows, name);
      if (rows[i]?.kind === "folder") {
        throw new Error("A folder already uses that name here.");
      }
      if (i >= 0 && rows[i].kind !== kind) {
        throw new Error("A different file type already uses that name.");
      }
      if (i >= 0 && (expected === null || (rows[i] as SandboxFile).text !== expected)) {
        return { conflict: rows[i] as SandboxFile };
      }
      if (kind !== "paint" && text.length > 500000) {
        throw new Error("This document is too large. The limit is 500,000 characters per file.");
      }
      const filename = i >= 0 ? rows[i].name : name;
      const file: SandboxFile = kind ? { name: filename, text, kind } : { name: filename, text };
      if (i < 0) {
        rows.push(file);
      } else {
        rows[i] = file;
      }
      put(rows, "The file couldn’t be saved.");
      return { file };
    },
  };
}
