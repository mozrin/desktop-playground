"use strict";

const languages = new Map<string, string>([
  ["en","English"],
  ["th","ไทย"],
  ["vi","Tiếng Việt"],
  ["id","Bahasa Indonesia"],
  ["ms","Bahasa Melayu"],
  ["fil","Filipino"],
  ["my","မြန်မာ"],
  ["km","ខ្មែរ"],
  ["lo","ລາວ"],
  ["zh-Hans","简体中文"],
  ["ja","日本語"],
  ["ko","한국어"],
  ["hi","हिन्दी"],
  ["bn","বাংলা"],
  ["ar","العربية"],
  ["es","Español"],
  ["pt-BR","Português (Brasil)"],
  ["fr","Français"],
  ["de","Deutsch"],
  ["ru","Русский"],
]);
let language = "en";
let catalog: Record<string, string> = {};
const languageKey = "desktop-playground:language";

function translate(key: string, ...values: (string | number)[]) {
  if (!key) {
    return "";
  }
  if (/^\d+$/.test(key)) {
    return Number(key).toLocaleString(language);
  }
  const message = Object.hasOwn(catalog, key) ? catalog[key] : key;
  return message.replace(/\{(\d+)\}/g, (_, index) => {
    const value = values[Number(index)];
    return typeof value === "number" ? value.toLocaleString(language) : value ?? "";
  });
}

const messages = new WeakMap<HTMLElement, {render: () => string; text: string}>();
function setMessage(element: HTMLElement, key: string, ...values: (string | number)[]) {
  const render = () => translate(key, ...values);
  const text = render();
  messages.set(element, {render, text});
  element.textContent = text;
  element.dataset.message = "";
}

function countMessage(count: number, singular: string, plural: string) {
  return translate(new Intl.PluralRules(language).select(count) === "one" ? singular : plural, count);
}

function localize(root: ParentNode) {
  const updates: (() => void)[] = [];
  const fixedLabels = new Set(["Desktop Playground", "DESKTOP PLAYGROUND", "THE DESKTOP PLAYGROUND",
    "Note.txt", "Klondike", "Wikipedia", "OK", "MC", "MR", "MS", "CE", "x²", "M+", "M−", "√x"]);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const original = node.textContent ?? "";
    const key = original.trim().replace(/\s+/g, " ");
    if (fixedLabels.has(key) || key.startsWith("GitHub:") || key.length < 2 || !/[a-z]/i.test(key) ||
        node.parentElement?.closest("script,svg,[translate=no],.release-name,#aboutRelease")) {
      continue;
    }
    if (node.parentElement instanceof HTMLOptionElement && !node.parentElement.hasAttribute("value")) {
      node.parentElement.value = key;
    }
    updates.push(() => {
      node.textContent = original.replace(original.trim(), () => translate(key));
    });
  }
  for (const element of root.querySelectorAll("[aria-label],[title],[placeholder]")) {
    for (const attr of ["aria-label", "title", "placeholder"]) {
      const key = element.getAttribute(attr);
      if (key && key !== "Desktop Playground" && key !== "Note.txt") {
        updates.push(() => element.setAttribute(attr, translate(key)));
      }
    }
  }
  return () => updates.forEach(update => update());
}

function languageFor(value: string) {
  if (languages.has(value)) {
    return value;
  }
  const base = value.toLowerCase().split("-")[0];
  if (base === "zh") {
    return "zh-Hans";
  }
  if (base === "pt") {
    return "pt-BR";
  }
  return languages.has(base) ? base : undefined;
}

(() => {
  const dialog = document.querySelector<HTMLDialogElement>("#languageDialog")!;
  const cards = document.querySelector<HTMLElement>("#languageCards")!;
  const error = document.querySelector<HTMLElement>("#languageError")!;
  const apply = localize(document);
  const choices = new Map<string, HTMLButtonElement>();
  let request = 0;

  async function select(locale: string, persist: boolean) {
    const current = ++request;
    let next: Record<string, string> = {};
    try {
      if (locale !== "en") {
        const response = await fetch("/locales/" + locale + ".json");
        if (!response.ok) {
          throw new Error("Unavailable language");
        }
        next = await response.json();
      }
    } catch {
      if (current === request) {
        error.hidden = false;
        error.textContent = translate("Unable to load this language. Try again.");
      }
      return;
    }
    if (request !== current) {
      return;
    }
    language = locale;
    catalog = next;
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    apply();
    for (const element of document.querySelectorAll<HTMLElement>("[data-message]")) {
      const message = messages.get(element);
      if (message && element.textContent === message.text) {
        message.text = message.render();
        element.textContent = message.text;
      }
    }
    for (const [code, button] of choices) {
      button.setAttribute("aria-pressed", String(code === locale));
    }
    document.dispatchEvent(new Event("language-change"));
    if (persist) {
      try {
        localStorage.setItem(languageKey, locale);
      } catch {
        // The current desktop can still use the selection.
      }
      dialog.close();
    }
  }

  for (const [code, native] of languages) {
    const button = document.createElement("button");
    button.type = "button";
    button.lang = code;
    button.dir = code === "ar" ? "rtl" : "ltr";
    button.textContent = native;
    button.setAttribute("aria-pressed", String(code === language));
    button.onclick = () => void select(code, true);
    cards.append(button);
    choices.set(code, button);
  }
  function show() {
    error.hidden = true;
    dialog.showModal();
    choices.get(language)?.focus();
  }
  document.querySelector<HTMLButtonElement>("#languageLauncher")!.onclick = show;
  document.querySelector<HTMLButtonElement>("#welcomeLanguage")!.onclick = show;
  document.querySelector<HTMLButtonElement>("#closeLanguage")!.onclick = () => dialog.close();

  let saved = "";
  try {
    saved = localStorage.getItem(languageKey) ?? "";
  } catch {}
  const initial = saved ? languageFor(saved) : navigator.languages.map(languageFor).find(Boolean);
  if (initial && initial !== "en") {
    void select(initial, false);
  }
})();
