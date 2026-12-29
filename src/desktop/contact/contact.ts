"use strict";

const guestAddress = "mozrin@gmail.com";
function guestDraft(subject: string, body = "") {
  return (
    "mailto:" +
    guestAddress +
    "?subject=" +
    encodeURIComponent(subject) +
    (body ? "&body=" + encodeURIComponent(body) : "")
  );
}

(() => {
  const contact = makeUtilityWindow("contact", "startContact", "contactTitlebar", "closeContact");
  const reason = $<HTMLSelectElement>("#contactReason");
  function updateContact() {
    $<HTMLAnchorElement>("#contactEmail").href = guestDraft("Windows Playground: " + reason.value);
  }
  reason.addEventListener("change", updateContact);
  updateContact();
  document.addEventListener("contact-hiring", () => {
    reason.value = "I want to hire you";
    updateContact();
    contact.show();
  });
  async function copyText(text: string, output: HTMLElement) {
    try {
      await navigator.clipboard.writeText(text);
      output.textContent = "Copied.";
    } catch {
      output.textContent = "Copy isn’t available here. Use the email link instead.";
    }
  }
  $<HTMLButtonElement>("#contactCopy").onclick = () => copyText(guestAddress, $("#contactStatus"));
})();
