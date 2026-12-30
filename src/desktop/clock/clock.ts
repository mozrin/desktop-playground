"use strict";

(() => {
  const app = makeUtilityWindow("clock", "startClock", "clockTitlebar", "closeClock");
  $("#clockLauncher").onclick = app.show;
  const now = $<HTMLTimeElement>("#clockNow");
  const watch = $("#stopwatchValue");
  const timer = $("#timerValue");
  const minutes = $<HTMLInputElement>("#timerMinutes");
  const seconds = $<HTMLInputElement>("#timerSeconds");
  const startWatch = $<HTMLButtonElement>("#stopwatchStart");
  const startTimer = $<HTMLButtonElement>("#timerStart");
  const message = $("#timerMessage");
  let elapsed = 0;
  let runningSince: number | null = null;
  let remaining = 300000;
  let deadline: number | null = null;
  let paused = false;

  function format(ms: number) {
    const total = Math.floor(ms / 1000);
    return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }

  function tick() {
    const time = Date.now();
    const current = new Date(time);
    now.dateTime = current.toISOString();
    now.textContent = current.toLocaleTimeString(language);
    $("#clockDate").textContent = current.toLocaleDateString(language, { dateStyle: "full" });
    const duration = elapsed + (runningSince === null ? 0 : time - runningSince);
    watch.textContent = format(duration) + "." + String(Math.floor(duration / 10) % 100).padStart(2, "0");
    if (deadline !== null) {
      remaining = Math.max(0, deadline - time);
      if (!remaining) {
        deadline = null;
        setMessage(startTimer, "Start");
        minutes.disabled = seconds.disabled = false;
        setMessage(message, "Time’s up!");
        $("#clockTask").classList.add("timer-finished");
      }
    }
    timer.textContent = format(Math.ceil(remaining / 1000) * 1000);
  }

  document.addEventListener("language-change", tick);
  startWatch.onclick = () => {
    if (runningSince === null) {
      runningSince = Date.now();
      setMessage(startWatch, "Pause");
    } else {
      elapsed += Date.now() - runningSince;
      runningSince = null;
      setMessage(startWatch, "Resume");
    }
    tick();
  };
  $("#stopwatchReset").onclick = () => {
    elapsed = 0;
    runningSince = null;
    setMessage(startWatch, "Start");
    tick();
  };

  function resetTimer() {
    deadline = null;
    paused = false;
    remaining = (Number(minutes.value) * 60 + Number(seconds.value)) * 1000;
    minutes.disabled = seconds.disabled = false;
    setMessage(startTimer, "Start");
    message.textContent = "";
    $("#clockTask").classList.remove("timer-finished");
    tick();
  }
  minutes.oninput = seconds.oninput = resetTimer;
  $("#timerReset").onclick = resetTimer;
  startTimer.onclick = () => {
    if (deadline !== null) {
      remaining = Math.max(0, deadline - Date.now());
      deadline = null;
      paused = true;
      setMessage(startTimer, "Resume");
      return;
    }
    if (!paused) {
      resetTimer();
    }
    if (!minutes.reportValidity() || !seconds.reportValidity() || remaining <= 0) {
      setMessage(message, "Enter a duration greater than zero.");
      return;
    }
    minutes.disabled = seconds.disabled = true;
    deadline = Date.now() + remaining;
    paused = false;
    setMessage(startTimer, "Pause");
    tick();
  };

  tick();
  setInterval(() => {
    if (deadline !== null || !$("#clockWindow").hidden) {
      tick();
    }
  }, 50);
})();
