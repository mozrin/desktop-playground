"use strict";

function createSandboxExplorer(
  drive: ReturnType<typeof createSandboxDrive>,
  actions: { openFile: (name: string) => void; newNote: (folder: string) => void },
) {
  const tree = $("#explorerTree"),
    files = $("#sandboxFiles");
  const pathBar = $("#explorerPath"),
    status = $("#explorerStatus"),
    up = $<HTMLButtonElement>("#explorerUp");
  const menu = $("#explorerMenu"),
    dialog = $<HTMLDialogElement>("#explorerFolderDialog"),
    field = $<HTMLInputElement>("#explorerFolderName");
  const expanded = new Set([""]);
  let path = "",
    targetFolder = "",
    returnFocus: HTMLElement | null = null;

  function icon(symbol?: string) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#" + symbol);
    svg.append(use);
    return svg;
  }
  function button(label: string, callback: (() => void) | null, symbol?: string) {
    const b = document.createElement("button");
    b.type = "button";
    if (symbol) {
      b.append(icon(symbol));
    }
    b.append(document.createTextNode(label));
    b.onclick = callback;
    return b;
  }
  function expandAncestors(folder: string) {
    for (let name = folder; name; name = drive.parentOf(name)) {
      expanded.add(name);
    }
    expanded.add("");
  }
  function navigate(folder: string) {
    path = folder;
    expandAncestors(folder);
    render();
  }
  function treeRow(folder: string, folderChildren: Map<string, string[]>) {
    const name = folder ? drive.base(folder) : "Sandbox (S:)";
    const li = document.createElement("li"),
      line = document.createElement("div");
    line.className = "explorer-tree-row";
    line.dataset.folder = folder;
    const children = folderChildren.get(folder) || [],
      isOpen = expanded.has(folder);
    const expand = button(isOpen ? "▾" : "▸", () => {
      if (isOpen) {
        expanded.delete(folder);
      } else {
        expanded.add(folder);
      }
      render();
      [...tree.querySelectorAll<HTMLElement>("[data-folder]")]
        .find((x) => x.dataset.folder === folder)
        ?.querySelector("button")
        ?.focus();
    });
    expand.className = "explorer-disclosure";
    expand.disabled = !children.length;
    expand.setAttribute("aria-expanded", String(isOpen && children.length > 0));
    expand.setAttribute("aria-label", translate(isOpen ? "Collapse {0}" : "Expand {0}", name));
    const select = button(
      name,
      () => {
        navigate(folder);
        [...tree.querySelectorAll<HTMLElement>("[data-folder]")]
          .find((x) => x.dataset.folder === folder)
          ?.querySelector<HTMLButtonElement>("button:last-child")
          ?.focus();
      },
      folder ? "yellowFolder" : "sandboxDisk",
    );
    select.className = "explorer-tree-select";
    if (folder) {
      bindEntryDrag(select, folder);
    }
    if (path === folder) {
      select.setAttribute("aria-current", "location");
    }
    line.append(expand, select);
    li.append(line);
    if (children.length && isOpen) {
      const ul = document.createElement("ul");
      for (const child of children) {
        ul.append(treeRow(child, folderChildren));
      }
      li.append(ul);
    }
    return li;
  }
  function renderPath() {
    pathBar.replaceChildren(button("Sandbox (S:)", () => navigate(""), "sandboxDisk"));
    let prefix = "";
    for (const part of path ? path.split("/") : []) {
      prefix = prefix ? prefix + "/" + part : part;
      const folder = prefix;
      const separator = document.createElement("span");
      separator.textContent = "›";
      separator.setAttribute("aria-hidden", "true");
      pathBar.append(
        separator,
        button(part, () => navigate(folder)),
      );
    }
    pathBar.lastElementChild!.setAttribute("aria-current", "location");
    pathBar.scrollLeft = pathBar.scrollWidth;
    up.disabled = !path;
  }
  function fileInfo(kind?: string) {
    if (kind === "wordpad") {
      return { app: "WordPad", symbol: "wordpadIcon", label: "WordPad document" };
    }
    return kind === "paint"
      ? { app: "Paint", symbol: "paintIcon", label: "PNG drawing" }
      : { app: "Notepad", symbol: "noteIcon", label: "Text document" };
  }
  function moveEntry(source: string, destination: string) {
    try {
      const moved = drive.moveEntry(source, destination);
      path = movedPath(path, moved);
      const branches = [...expanded];
      expanded.clear();
      for (const branch of branches) {
        expanded.add(movedPath(branch, moved));
      }
      expandAncestors(destination);
      document.dispatchEvent(new CustomEvent("sandbox-moved", { detail: moved }));
      render();
      setMessage(status, "Moved to {0}", "S:\\" + moved.to.replaceAll("/", "\\"));
    } catch (error) {
      setMessage(status, (error as Error).message);
    }
  }

  function bindEntryDrag(item: HTMLButtonElement, source: string) {
    let ghost: HTMLElement | undefined;
    let target: HTMLElement | undefined;
    let dragged = false;
    function folderAt(event: PointerEvent) {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const folder = hit?.closest<HTMLElement>("[data-folder]") ??
        hit?.closest("li")?.querySelector<HTMLElement>("[data-folder]");
      if (folder && (files.contains(folder) || tree.contains(folder))) {
        return folder;
      }
    }
    function clear() {
      ghost?.remove();
      ghost = undefined;
      target?.classList.remove("drop-target");
      target = undefined;
    }
    item.addEventListener("pointerdown", () => {
      dragged = false;
    });
    item.addEventListener("click", event => {
      if (dragged && event.detail !== 0) {
        event.stopImmediatePropagation();
      }
    }, true);
    bindDrag(item, item, () => true, (_box, _dx, _dy, event) => {
      if (!ghost) {
        dragged = true;
        ghost = document.createElement("span");
        ghost.className = "explorer-drag-label";
        ghost.textContent = drive.base(source);
        ghost.setAttribute("aria-hidden", "true");
        desk.append(ghost);
      }
      ghost.style.left = Math.min(event.clientX + 14, innerWidth - ghost.offsetWidth) + "px";
      ghost.style.top = Math.min(event.clientY + 14, innerHeight - ghost.offsetHeight) + "px";
      const hit = folderAt(event);
      const destination = hit?.dataset.folder;
      const folder = destination === source || destination?.startsWith(source + "/") ||
        destination === drive.parentOf(source) ? undefined : hit;
      if (folder !== target) {
        target?.classList.remove("drop-target");
        target = folder;
        target?.classList.add("drop-target");
      }
    }, event => {
      const destination = folderAt(event)?.dataset.folder;
      clear();
      if (destination !== undefined) {
        moveEntry(source, destination);
      }
    });
    item.addEventListener("pointercancel", clear);
    item.addEventListener("lostpointercapture", clear);
  }

  function render() {
    tree.replaceChildren();
    files.replaceChildren();
    const table = document.createElement("ul");
    try {
      const folders = drive.folders();
      if (path && !folders.includes(path)) {
        path = "";
      }
      renderPath();
      const children = new Map<string, string[]>();
      for (const folder of folders) {
        const parent = drive.parentOf(folder);
        if (!children.has(parent)) {
          children.set(parent, []);
        }
        children.get(parent)!.push(folder);
      }
      const root = document.createElement("ul");
      root.append(treeRow("", children));
      tree.append(root);
      const entries = drive.children(path);
      const add = (entry: SandboxEntry, isFolder: boolean) => {
        const li = document.createElement("li");
        const info = fileInfo(entry.kind);
        const item = button(drive.base(entry.name), null, isFolder ? "yellowFolder" : info.symbol);
        if (isFolder) {
          item.dataset.folder = entry.name;
        } else {
          item.dataset.file = entry.name;
          item.dataset.kind = entry.kind ?? "";
        }
        bindEntryDrag(item, entry.name);
        const open = () => (isFolder ? navigate(entry.name) : actions.openFile(entry.name));
        item.onclick = open;
        const type = document.createElement("span");
        type.textContent = translate(isFolder ? "File folder" : info.label);
        li.append(item, type);
        table.append(li);
      };
      const dirs = entries.filter((x) => x.kind === "folder"),
        docs = entries.filter((x) => x.kind !== "folder");
      const head = document.createElement("div");
      head.className = "explorer-details-head";
      const name = document.createElement("span"),
        type = document.createElement("span");
      setMessage(name, "Name");
      setMessage(type, "Type");
      head.append(name, type);
      files.append(head);
      dirs.forEach((d) => add(d, true));
      docs.forEach((f) => add(f, false));
      if (entries.length) {
        files.append(table);
      } else {
        const empty = document.createElement("p");
        setMessage(empty, "This folder is empty.");
        files.append(empty);
      }
      status.textContent =
        countMessage(entries.length, "{0} item", "{0} items") + " · " + translate("Stored in this browser");
    } catch (err) {
      setMessage(status, (err as Error).message);
    }
  }
  function showFolderDialog(folder: string) {
    targetFolder = folder;
    $("#explorerFolderLocation").textContent = "S:\\" + folder.replaceAll("/", "\\");
    $("#explorerFolderError").textContent = "";
    field.value = "";
    dialog.showModal();
    field.focus();
  }
  $<HTMLFormElement>("#explorerFolderForm").onsubmit = (event) => {
    event.preventDefault();
    try {
      const newFolder = drive.makeFolder(field.value, targetFolder);
      dialog.close();
      navigate(targetFolder);
      [...files.querySelectorAll<HTMLElement>("[data-folder]")]
        .find((x) => x.dataset.folder === newFolder)
        ?.focus();
    } catch (err) {
      setMessage($("#explorerFolderError"), (err as Error).message);
    }
  };
  $<HTMLButtonElement>("#explorerFolderCancel").onclick = () => dialog.close();
  $<HTMLButtonElement>("#explorerFolderNew").onclick = () => showFolderDialog(path);
  $<HTMLButtonElement>("#explorerNew").onclick = () => actions.newNote(path);
  up.onclick = () => navigate(drive.parentOf(path));

  function dismiss(restore = false) {
    if (menu.hidden) {
      return;
    }
    menu.hidden = true;
    if (restore && returnFocus?.isConnected) {
      returnFocus.focus();
    }
  }
  function openMenu(event: MouseEvent) {
    const folder = (event.target as Element).closest<HTMLElement>("[data-folder]")?.dataset.folder;
    const fileButton = (event.target as Element).closest<HTMLElement>("[data-file]");
    const file = fileButton?.dataset.file;
    const destination = folder ?? path;
    event.preventDefault();
    returnFocus =
      (event.target as Element).closest<HTMLElement>("button") || (document.activeElement as HTMLElement);
    menu.replaceChildren();
    const add = (label: string, action: () => void, symbol?: string) => {
      const b = button(
        label,
        () => {
          dismiss(true);
          action();
        },
        symbol,
      );
      b.setAttribute("role", "menuitem");
      menu.append(b);
    };
    if (file) {
      const info = fileInfo(fileButton?.dataset.kind);
      add(translate("Open in {0}", translate(info.app)), () => actions.openFile(file), info.symbol);
    } else {
      if (folder !== undefined && folder !== path) {
        add(translate("Open…"), () => navigate(folder), "yellowFolder");
      }
      add(translate("New folder…"), () => showFolderDialog(destination), "yellowFolder");
      add(translate("New note"), () => actions.newNote(destination), "noteIcon");
    }
    menu.hidden = false;
    const rect = (event.target as Element).getBoundingClientRect(),
      desktop = desk.getBoundingClientRect(),
      area = workArea();
    menu.style.left =
      clamp((event.clientX || rect.left) - desktop.left, 0, area.width - menu.offsetWidth) + "px";
    menu.style.top =
      clamp((event.clientY || rect.bottom) - desktop.top, 0, area.height - menu.offsetHeight) + "px";
    menu.querySelector("button")?.focus();
  }
  tree.addEventListener("contextmenu", openMenu);
  files.addEventListener("contextmenu", openMenu);
  menu.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      dismiss(true);
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      return;
    }
    event.preventDefault();
    const items = Array.from(menu.children) as HTMLElement[],
      index = items.indexOf(document.activeElement as HTMLElement);
    const move: Record<string, number> = {
      ArrowUp: (index + items.length - 1) % items.length,
      ArrowDown: (index + 1) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    items[move[event.key]]?.focus();
  };
  menu.addEventListener("focusout", (e) => {
    if (!menu.contains(e.relatedTarget as Node | null)) {
      dismiss();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target as Node)) {
      dismiss();
    }
  });
  document.addEventListener("explorer-hide", () => dismiss());
  addEventListener("resize", () => dismiss());
  const explorer = $("#explorerWindow");
  const app = makeUtilityWindow(
    "explorer",
    "startExplorer",
    "explorerTitlebar",
    "closeExplorer",
    null,
    render,
  );
  addEventListener("storage", (event) => {
    if ((event.key === sandboxKey || event.key === null) && !explorer.hidden) {
      render();
    }
  });
  document.addEventListener("language-change", render);
  return { render, show: app.show };
}
