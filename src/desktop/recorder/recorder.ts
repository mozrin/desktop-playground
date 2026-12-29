"use strict";

(() => {
  makeUtilityWindow("recorder", "startRecorder", "recorderTitlebar", "closeRecorder");
  const start = $<HTMLButtonElement>("#recordStart");
  const stop = $<HTMLButtonElement>("#recordStop");
  const status = $("#recordStatus");
  const time = $("#recordTime");
  const playback = $("#recordPlayback");
  const audio = $<HTMLAudioElement>("#recordAudio");
  const download = $<HTMLAnchorElement>("#recordDownload");
  let recorder: MediaRecorder | null = null;
  let pending = false;
  let timer: number | undefined;
  let recordingUrl = "";

  function releaseStream(stream: MediaStream) {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  function finish() {
    clearInterval(timer);
    recorder = null;
    start.disabled = false;
    stop.disabled = true;
    $("#recorderWindow").classList.remove("recording");
  }

  function showRecording(blob: Blob) {
    if (recordingUrl) {
      URL.revokeObjectURL(recordingUrl);
    }
    recordingUrl = URL.createObjectURL(blob);
    audio.src = recordingUrl;
    download.href = recordingUrl;
    const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
    download.download = "Recording." + extension;
    playback.hidden = false;
    status.textContent = "Ready to play or download.";
  }

  function record(stream: MediaStream) {
    const session = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    let failed = false;
    session.ondataavailable = (event) => {
      if (event.data.size) {
        chunks.push(event.data);
      }
    };
    session.onerror = () => {
      failed = true;
      status.textContent = "Recording failed. Try again.";
    };
    session.onstop = () => {
      releaseStream(stream);
      finish();
      if (!failed && chunks.length) {
        showRecording(new Blob(chunks, { type: session.mimeType || chunks[0].type }));
      } else if (!failed) {
        status.textContent = "No audio was captured. Try a longer recording.";
      }
    };
    session.start();
    recorder = session;
    playback.hidden = true;
    stop.disabled = false;
    $("#recorderWindow").classList.add("recording");
    status.textContent = "Recording from your microphone.";
    const started = performance.now();
    time.textContent = "00:00";
    timer = window.setInterval(() => {
      const seconds = Math.floor((performance.now() - started) / 1000);
      time.textContent = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" +
        String(seconds % 60).padStart(2, "0");
    }, 250);
  }

  start.onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      status.textContent = "Microphone recording is unavailable in this browser.";
      return;
    }
    audio.pause();
    start.disabled = true;
    pending = true;
    status.textContent = "Waiting for microphone access…";
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!pending) {
        releaseStream(stream);
        start.disabled = false;
        status.textContent = "Select Record to start a new clip.";
        return;
      }
      record(stream);
    } catch (error) {
      if (stream) {
        releaseStream(stream);
      }
      finish();
      const reason = error instanceof DOMException ? error.name : "";
      status.textContent = reason === "NotAllowedError" ? "Allow microphone access in your browser and try again."
        : reason === "NotFoundError" ? "No microphone found. Connect one and try again."
        : "Couldn’t start recording. Check your microphone and try again.";
    } finally {
      pending = false;
    }
  };

  function stopRecording() {
    pending = false;
    if (recorder?.state === "recording") {
      status.textContent = "Finishing recording…";
      recorder.stop();
      releaseStream(recorder.stream);
      stop.disabled = true;
    }
  }
  stop.onclick = stopRecording;
  document.addEventListener("recorder-hide", () => {
    stopRecording();
    audio.pause();
  });
  addEventListener("pagehide", stopRecording);
})();
