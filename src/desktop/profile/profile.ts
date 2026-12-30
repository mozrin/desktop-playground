"use strict";

(() => {
  const form = $<HTMLFormElement>("#profileForm");
  const display = $<HTMLInputElement>("#profileDisplay");
  const location = $<HTMLInputElement>("#profileLocation");
  const about = $<HTMLTextAreaElement>("#profileAbout");
  const status = $("#profileStatus");
  const dialog = $<HTMLDialogElement>("#deleteUser");
  const confirm = $<HTMLButtonElement>("#deleteConfirm");
  const save = $<HTMLButtonElement>("#profileSave");
  let edited = false;

  makeUtilityWindow("profile", "startProfile", "profileTitlebar", "closeProfile", null, () => {
    const details = desktopSession.details;
    if (details && !edited) {
      display.value = details.display;
      location.value = details.location;
      about.value = details.about;
      status.textContent = "";
    }
  });

  form.oninput = () => {
    edited = true;
    status.textContent = "";
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled) {
      return;
    }
    save.disabled = true;
    edited = false;
    try {
      const result = await desktopSession.request("save", {
        display: display.value, location: location.value, about: about.value,
      });
      if (result.error) {
        edited = true;
        status.textContent = result.error;
      } else if (!edited) {
        status.textContent = "Profile saved.";
      }
    } catch {
      edited = true;
      status.textContent = "Unable to save. Try again.";
    } finally {
      save.disabled = false;
    }
  };

  $("#profileDelete").onclick = () => {
    $("#deleteName").textContent = $("#profileName").textContent;
    $("#deleteError").textContent = "";
    dialog.showModal();
  };
  $("#deleteCancel").onclick = () => dialog.close();
  dialog.addEventListener("cancel", event => {
    if (confirm.disabled) {
      event.preventDefault();
    }
  });
  confirm.onclick = async () => {
    confirm.disabled = true;
    $<HTMLButtonElement>("#deleteCancel").disabled = true;
    try {
      const result = await desktopSession.request("delete");
      if (result.deleted || result.expired) {
        return;
      }
      $("#deleteError").textContent = result.error ?? "Unable to delete your user.";
    } catch {
      $("#deleteError").textContent = "Unable to confirm deletion. Try again.";
    }
    confirm.disabled = false;
    $<HTMLButtonElement>("#deleteCancel").disabled = false;
  };
})();
