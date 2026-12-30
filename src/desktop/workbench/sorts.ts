"use strict";

const sortMenu = $("#sortMenu"),
  sortDialog = $<HTMLDialogElement>("#sortDialog"),
  sortForm = $<HTMLFormElement>("#sortForm");
const sortList = $("#savedSorts"),
  sortName = $<HTMLInputElement>("#sortName"),
  deleteDialog = $<HTMLDialogElement>("#deleteSortDialog");
let itemCollator = new Intl.Collator(language, { numeric: true, sensitivity: "base" });
const sortFields = ["Item name", "Type", "Status"];
const savedSorts = read<SavedSort[]>("sorts", []).filter(
  (s) =>
    s &&
    typeof s.label === "string" &&
    (s.base === "all" || s.base === "ready") &&
    sortFields[s.field] &&
    [1, -1].includes(s.direction),
);
const baseLabel = (key: string) => (key === "ready" ? "Ready" : "All items");

function sortRows(rows: { item: string[]; i: number }[], sort: SavedSort) {
  return rows.sort(
    (a, b) => sort.direction * itemCollator.compare(a.item[sort.field], b.item[sort.field]) || a.i - b.i,
  );
}

function updateSortButton(b: HTMLElement, sort: SavedSort) {
  b.setAttribute("aria-label", sort.label);
  b.title = sort.label + " · " + translate(baseLabel(sort.base)) + " · " + translate(sortFields[sort.field]);
  b.querySelector("span")!.textContent = sort.label;
}
function addSortButton(sort: SavedSort) {
  const b = document.createElement("button"),
    text = document.createElement("span"),
    icon = document.createElement("b");
  b.type = "button";
  b.className = "nav sort-nav";
  b.dataset.sort = String(sortList.children.length);
  b.setAttribute("aria-pressed", "false");
  icon.textContent = sort.direction === 1 ? "↑" : "↓";
  icon.setAttribute("aria-hidden", "true");
  b.append(icon, text);
  updateSortButton(b, sort);
  b.onclick = () => selectView(b, sort);
  sortList.append(b);
  sortList.hidden = false;
  return b;
}
savedSorts.forEach(addSortButton);
document.addEventListener("language-change", () => {
  itemCollator = new Intl.Collator(language, { numeric: true, sensitivity: "base" });
  savedSorts.forEach((sort, index) => updateSortButton(sortList.children[index] as HTMLElement, sort));
});

let sortOrigin: HTMLElement | null = null,
  base = "all",
  contextSort: SavedSort | null = null,
  editing: SavedSort | null = null,
  pendingDelete: SavedSort | null = null;
function closeSortMenu(restore = false) {
  if (sortMenu.hidden) {
    return;
  }
  sortMenu.hidden = true;
  if (restore) {
    sortOrigin?.focus();
  }
}
$("#sidebar").addEventListener("contextmenu", (e) => {
  if ((e.target as Element).closest<HTMLElement>("#appearance,#addSort")) {
    return;
  }
  e.preventDefault();
  sortOrigin =
    (e.target as Element).closest<HTMLElement>("[data-view],[data-sort]") ??
    $("#sidebar .active") ??
    $("[data-view=all]");
  contextSort = savedSorts[Number(sortOrigin.dataset.sort)] ?? null;
  base = sortOrigin.dataset.view ?? contextSort?.base ?? view;
  $<HTMLButtonElement>("#renameSort").hidden = $<HTMLButtonElement>("#deleteSort").hidden = !contextSort;
  const d = desk.getBoundingClientRect(),
    b = sortOrigin.getBoundingClientRect();
  const x = e.clientX || b.left + 12,
    y = e.clientY || b.bottom;
  closeIconMenu();
  setStart(false);
  sortMenu.hidden = false;
  const area = workArea();
  sortMenu.style.left = clamp(x - d.left, 0, area.width - sortMenu.offsetWidth) + "px";
  sortMenu.style.top = clamp(y - d.top, 0, area.height - sortMenu.offsetHeight) + "px";
  $<HTMLButtonElement>("#createSort").focus();
});
document.addEventListener("pointerdown", (e) => {
  if (!sortMenu.contains(e.target as Node)) {
    closeSortMenu();
  }
});
sortMenu.addEventListener("focusout", (e) => {
  if (!sortMenu.contains(e.relatedTarget as Node | null)) {
    closeSortMenu();
  }
});
sortMenu.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    closeSortMenu(true);
    return;
  }
  const choices = [...sortMenu.querySelectorAll<HTMLElement>("button:not([hidden])")],
    i = choices.indexOf(document.activeElement as HTMLElement);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    choices[(i + (e.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length].focus();
  }
});
addEventListener("resize", () => closeSortMenu());
function openSortDialog(source: string, sort: SavedSort | null = null) {
  base = source;
  editing = sort;
  sortForm.reset();
  sortName.setCustomValidity("");
  setMessage($("#sortTitle"), sort ? "Rename sort" : "Create sort");
  setMessage($("#saveSort"), sort ? "Rename sort" : "Save sort");
  $("#sortOptions").hidden = Boolean(sort);
  setMessage($("#sortBase"), "Based on {0}", translate(baseLabel(base)));
  if (sort) {
    sortName.value = sort.label;
  }
  sortDialog.showModal();
  sortName.focus();
  if (sort) {
    sortName.select();
  }
}
$<HTMLButtonElement>("#createSort").onclick = () => {
  closeSortMenu(true);
  openSortDialog(base);
};
$<HTMLButtonElement>("#addSort").onclick = () => openSortDialog(view);
$<HTMLButtonElement>("#renameSort").onclick = () => {
  if (!contextSort) {
    return;
  }
  closeSortMenu(true);
  openSortDialog(base, contextSort);
};
$<HTMLButtonElement>("#cancelSort").onclick = () => sortDialog.close();
sortName.oninput = () => sortName.setCustomValidity("");
sortForm.onsubmit = (e) => {
  e.preventDefault();
  const label = sortName.value.trim(),
    names = [...savedSorts.filter((s) => s !== editing).map((s) => s.label), "Ready", "All items"];
  if (!label || names.some((name) => itemCollator.compare(name, label) === 0)) {
    sortName.setCustomValidity(
      translate(label ? "Choose a different name for this sort." : "Enter a name for this sort."),
    );
    sortName.reportValidity();
    return;
  }
  if (editing) {
    const b = sortList.children[savedSorts.indexOf(editing)] as HTMLElement;
    editing.label = label;
    write("sorts", savedSorts);
    updateSortButton(b, editing);
    sortDialog.close();
    if (selectedSort === editing) {
      selectView(b, editing);
    }
    b.focus();
    return;
  }
  const sort = {
    label,
    base,
    field: Number($<HTMLSelectElement>("select[name=field]").value),
    direction: Number($<HTMLSelectElement>("select[name=direction]").value),
  };
  savedSorts.push(sort);
  write("sorts", savedSorts);
  const b = addSortButton(sort);
  sortDialog.close();
  selectView(b, sort);
  b.focus();
};
$<HTMLButtonElement>("#deleteSort").onclick = () => {
  if (!contextSort) {
    return;
  }
  pendingDelete = contextSort;
  closeSortMenu(true);
  setMessage($("#deleteSortHelp"), "Remove “{0}” from the sidebar? Workbench items won’t change.", pendingDelete.label);
  deleteDialog.showModal();
};
$<HTMLButtonElement>("#cancelDeleteSort").onclick = () => deleteDialog.close();
$<HTMLFormElement>("#deleteSortForm").onsubmit = (e) => {
  e.preventDefault();
  const sort = pendingDelete;
  if (!sort) {
    return;
  }
  const index = savedSorts.indexOf(sort);
  if (index < 0) {
    deleteDialog.close();
    return;
  }
  const fallback = $('[data-view="' + sort.base + '"]');
  const b = sortList.children[index] as HTMLElement;
  savedSorts.splice(index, 1);
  write("sorts", savedSorts);
  deleteDialog.close();
  b.remove();
  [...sortList.children].forEach((button, i) => {
    (button as HTMLElement).dataset.sort = String(i);
  });
  sortList.hidden = !savedSorts.length;
  if (selectedSort === sort) {
    selectView(fallback);
  }
  fallback.focus();
};
