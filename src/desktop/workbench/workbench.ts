"use strict";

const initial = [
  ["Overview dashboard", "Screen", "Ready"],
  ["New customer", "Flow", "In review"],
  ["Order list", "Screen", "Ready"],
  ["Date picker", "Component", "Draft"],
  ["Preferences", "Screen", "Draft"],
  ["Bulk edit", "Flow", "In review"],
  ["Details panel", "Component", "Ready"],
  ["Export dialog", "Flow", "Draft"],
  ["Empty state", "Component", "Draft"],
  ["Activity history", "Screen", "Ready"],
  ["Customer details", "Screen", "In review"],
  ["Confirmation dialog", "Component", "Ready"],
];
let items = read("items", [...initial]),
  view = "all",
  selectedSort: SavedSort | null = null,
  activeIndex = -1;
function render() {
  const q = $<HTMLInputElement>("#searchBox").value.trim().toLowerCase();
  let displayed = 0;
  const fragment = document.createDocumentFragment();
  const rows = items
    .map((item, i) => {
      const [name, type, state] = item;
      const label = initial.includes(item) ? translate(name) : name;
      return { item: [label, translate(type), translate(state)], i };
    })
    .filter(
      ({ item, i }) => (view !== "ready" || items[i][2] === "Ready") && item.join(" ").toLowerCase().includes(q),
    );
  if (selectedSort) {
    sortRows(rows, selectedSort);
  }
  rows.forEach(({ item: [name, type, state], i }) => {
    const row = document.createElement("tr");
    row.insertCell().textContent = name;
    row.insertCell().textContent = type;
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.dataset.state = items[i][2];
    badge.textContent = state;
    row.insertCell().append(badge);
    const edit = document.createElement("button");
    edit.textContent = translate("Edit");
    edit.setAttribute("aria-label", translate("Edit {0}", name));
    edit.onclick = () => openEditor(i);
    row.insertCell().append(edit);
    fragment.append(row);
    displayed++;
  });
  if (!displayed) {
    const row = document.createElement("tr");
    const cell = row.insertCell();
    cell.colSpan = 4;
    cell.textContent = translate("No matching items.");
    fragment.append(row);
  }
  table.replaceChildren(fragment);
  $("#count").textContent = translate(items.length === 1 ? "{0} of {1} item" : "{0} of {1} items", displayed, items.length);
}
function selectView(b: HTMLElement, sort: SavedSort | null = null) {
  selectedSort = sort;
  view = sort?.base ?? b.dataset.view ?? "all";
  const label = sort?.label ?? translate(view === "ready" ? "Ready" : "All items");
  for (const n of document.querySelectorAll<HTMLElement>("[data-view],[data-sort]")) {
    n.classList.toggle("active", n === b);
    n.setAttribute("aria-pressed", String(n === b));
  }
  $("#heading").textContent = label;
  $("#crumb").textContent = translate("WORKSPACE") + " / " + label.toLocaleUpperCase(language);
  render();
}
for (const b of document.querySelectorAll<HTMLElement>("[data-view]")) {
  b.onclick = () => selectView(b);
}
$<HTMLInputElement>("#searchBox").oninput = render;
render();
document.addEventListener("language-change", () => selectView($("#sidebar .active"), selectedSort));
const dialog = $<HTMLDialogElement>("#editor"),
  form = $<HTMLFormElement>("#itemForm"),
  deleteItemDialog = $<HTMLDialogElement>("#deleteItemDialog");
const itemName = $<HTMLInputElement>("input[name=name]"),
  itemType = $<HTMLSelectElement>("select[name=type]"),
  itemStatus = $<HTMLSelectElement>("select[name=status]");
function openEditor(index: number) {
  activeIndex = index;
  const [name, type, state] = items[index] || ["", "Screen", "Draft"];
  setMessage($("#dialogTitle"), index < 0 ? "New item" : "Edit item");
  $<HTMLButtonElement>("#deleteItem").hidden = index < 0;
  itemName.value = name;
  itemType.value = type;
  itemStatus.value = state;
  dialog.showModal();
  itemName.focus();
}
$<HTMLButtonElement>("#add").onclick = () => openEditor(-1);
$<HTMLButtonElement>("#cancelEdit").onclick = () => dialog.close();
$<HTMLButtonElement>("#deleteItem").onclick = () => {
  if (activeIndex < 0 || !items[activeIndex]) {
    return;
  }
  deleteItemDialog.returnValue = "";
  setMessage($("#deleteItemHelp"), "Delete “{0}” from Workbench?", items[activeIndex][0]);
  deleteItemDialog.showModal();
};
deleteItemDialog.addEventListener("close", () => {
  if (deleteItemDialog.returnValue !== "delete" || !dialog.open || activeIndex < 0 || !items[activeIndex]) {
    return;
  }
  items.splice(activeIndex, 1);
  write("items", items);
  activeIndex = -1;
  dialog.close();
  render();
  $<HTMLInputElement>("#searchBox").focus();
});
itemName.addEventListener("input", (e) => (e.target as HTMLInputElement).setCustomValidity(""));
form.onsubmit = (e) => {
  e.preventDefault();
  const name = itemName.value.trim();
  if (!name) {
    itemName.setCustomValidity(translate("Enter an item name."));
    form.reportValidity();
    return;
  }
  const value = [name, itemType.value, itemStatus.value];
  if (activeIndex < 0) {
    items.unshift(value);
    $<HTMLInputElement>("#searchBox").value = "";
    $('[data-view="all"]').click();
  } else {
    items[activeIndex] = value;
  }
  write("items", items);
  dialog.close();
  render();
};
