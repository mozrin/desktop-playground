"use strict";

function createChatCalls(report: (text: string) => void, show: (peer: ChatPeer) => void) {
  const panel = $("#chatCall");
  const status = $("#chatCallStatus");
  const remote = $<HTMLVideoElement>("#chatRemote");
  const local = $<HTMLVideoElement>("#chatLocal");
  const media = $(".chat-media");
  const prompt = $<HTMLDialogElement>("#incomingCall");
  const mute = $("#chatMute");
  const camera = $("#chatCamera");
  const access = $("#mediaAccess");

  type Call = {
    peer: ChatPeer;
    id: string;
    video: boolean;
    incoming: boolean;
    timer: number;
    stream?: MediaStream;
    connection?: RTCPeerConnection;
    pending: RTCIceCandidateInit[];
    outgoing: Promise<void>;
    incomingSignals: Promise<void>;
  };
  let active: Call | undefined;

  function permissionError(error: unknown) {
    if (!navigator.mediaDevices) {
      return "Calls require HTTPS and a browser with camera and microphone support.";
    }
    if (error instanceof DOMException && error.name === "NotFoundError") {
      return "Check that your camera and microphone are connected.";
    }
    if (error instanceof DOMException && error.name === "NotReadableError") {
      return "Another app may be using your camera or microphone.";
    }
    return "Allow camera and microphone access in your browser’s site settings, then try again.";
  }

  async function checkMedia() {
    setMessage(access, "Allow camera and microphone access for calls.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      stream.getTracks().forEach(track => track.stop());
      access.textContent = "";
    } catch (error) {
      setMessage(access, permissionError(error));
      report(permissionError(error));
    }
  }

  async function signal(call: Call, kind: string, value = "") {
    const result = await desktopSession.request("send", {
      to: call.peer.id, kind, call: call.id, value,
    });
    if (result.error || result.expired) {
      throw new Error(result.error ?? "Session ended.");
    }
  }

  function stop(message = "", notify = true) {
    const call = active;
    if (!call) {
      return;
    }
    active = undefined;
    clearTimeout(call.timer);
    prompt.close();
    call.stream?.getTracks().forEach(track => track.stop());
    call.connection?.close();
    remote.srcObject = null;
    local.srcObject = null;
    panel.hidden = true;
    report(message);
    if (notify) {
      void signal(call, "end").catch(() => {});
    }
  }

  function fail(call: Call, message: string) {
    if (active === call) {
      stop(message);
    }
  }

  function begin(peer: ChatPeer, video: boolean, invite?: ChatEvent) {
    const call: Call = {
      peer, video, id: invite?.call ?? crypto.randomUUID(), incoming: !!invite,
      pending: [], outgoing: Promise.resolve(), incomingSignals: Promise.resolve(),
      timer: window.setTimeout(() => stop("No answer."), 45000),
    };
    active = call;
    if (invite) {
      setMessage($("#incomingTitle"), video ? "Incoming video call" : "Incoming voice call");
      setMessage($("#incomingCaller"), "{0} is calling you.", peer.name);
      prompt.showModal();
    } else {
      report("");
      panel.hidden = false;
      media.hidden = mute.hidden = camera.hidden = true;
      setMessage(status, "Calling {0}…", peer.name);
      void signal(call, video ? "video" : "voice").catch(error => fail(call, error.message));
    }
    return call;
  }

  function queueSignal(call: Call, kind: string, value: string) {
    call.outgoing = call.outgoing.then(async () => {
      if (active === call) {
        await signal(call, kind, value);
      }
    }).catch(() => fail(call, "Unable to send call details. Try again."));
  }

  function connectionFor(call: Call) {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
    call.connection = pc;
    pc.onicecandidate = event => {
      if (event.candidate) {
        queueSignal(call, "candidate", JSON.stringify(event.candidate.toJSON()));
      }
    };
    pc.ontrack = event => {
      if (active === call) {
        remote.srcObject = event.streams[0] ?? new MediaStream([event.track]);
        void remote.play().catch(() => report("Tap the call to play audio."));
      }
    };
    pc.onconnectionstatechange = () => {
      if (active !== call) {
        return;
      }
      if (pc.connectionState === "connected") {
        clearTimeout(call.timer);
        status.textContent = translate(call.video ? "Video call" : "Voice call") + " · " + call.peer.name;
      } else if (pc.connectionState === "disconnected") {
        setMessage(status, "Reconnecting · {0}", call.peer.name);
        clearTimeout(call.timer);
        call.timer = window.setTimeout(() => stop("Call disconnected."), 15000);
      } else if (pc.connectionState === "failed") {
        stop("Couldn’t connect directly. Try another network or continue by text.");
      }
    };
    return pc;
  }

  async function connect(call: Call) {
    clearTimeout(call.timer);
    call.timer = window.setTimeout(() => stop("Connection timed out. Check permissions and network."), 45000);
    panel.hidden = false;
    media.hidden = mute.hidden = camera.hidden = true;
    setMessage(status, "Connecting · {0}", call.peer.name);
    const pc = connectionFor(call);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: call.video });
    if (active !== call) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    call.stream = stream;
    mute.hidden = false;
    setMessage(mute, "Mute");
    camera.hidden = !call.video;
    setMessage(camera, "Camera off");
    media.hidden = !call.video;
    local.srcObject = call.video ? stream : null;
    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }
    if (call.incoming) {
      await signal(call, "accept");
    } else {
      await pc.setLocalDescription(await pc.createOffer());
      queueSignal(call, "offer", pc.localDescription!.sdp);
    }
  }

  async function negotiate(call: Call, event: ChatEvent) {
    if (active !== call) {
      return;
    }
    if (event.kind === "accept" && !call.incoming && !call.connection) {
      await connect(call);
      return;
    }
    const pc = call.connection;
    if (!pc) {
      return;
    }
    if (event.kind === "candidate") {
      const candidate: RTCIceCandidateInit = JSON.parse(event.value);
      if (pc.remoteDescription) {
        await pc.addIceCandidate(candidate);
      } else {
        call.pending.push(candidate);
      }
    } else if (event.kind === (call.incoming ? "offer" : "answer") && !pc.remoteDescription) {
      await pc.setRemoteDescription({ type: event.kind, sdp: event.value });
      for (const candidate of call.pending) {
        await pc.addIceCandidate(candidate);
      }
      call.pending.length = 0;
      if (call.incoming) {
        await pc.setLocalDescription(await pc.createAnswer());
        queueSignal(call, "answer", pc.localDescription!.sdp);
      }
    }
  }

  function receive(event: ChatEvent) {
    if (event.kind === "voice" || event.kind === "video") {
      if (active) {
        void desktopSession.request("send", {
          to: event.from.id, kind: "decline", call: event.call, value: "",
        }).catch(() => {});
      } else {
        begin(event.from, event.kind === "video", event);
      }
      return;
    }
    const call = active;
    if (!call || call.id !== event.call || call.peer.id !== event.from.id) {
      return;
    }
    if (event.kind === "end" || event.kind === "decline") {
      stop(event.kind === "decline" ? "Call declined." : "Call ended.", false);
    } else if (event.kind === "handled" && prompt.open) {
      stop("Answered on another desktop.", false);
    } else {
      call.incomingSignals = call.incomingSignals.then(() => negotiate(call, event)).catch(error => {
        fail(call, call.stream ? "Unable to connect the call." : permissionError(error));
      });
    }
  }

  prompt.addEventListener("cancel", event => event.preventDefault());
  $("#chatAnswer").onclick = () => {
    if (active && prompt.open) {
      const call = active;
      prompt.close();
      show(call.peer);
      void connect(call).catch(error => fail(call, call.stream ? "Unable to connect the call." : permissionError(error)));
    }
  };
  $("#chatIgnore").onclick = () => stop("", false);
  $("#chatDecline").onclick = () => {
    if (active && prompt.open) {
      void signal(active, "decline").catch(() => {});
      stop("", false);
    }
  };
  mute.onclick = () => {
    const track = active?.stream?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMessage(mute, track.enabled ? "Mute" : "Unmute");
    }
  };
  camera.onclick = () => {
    const track = active?.stream?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMessage(camera, track.enabled ? "Camera off" : "Camera on");
    }
  };
  status.onclick = () => {
    if (remote.srcObject) {
      void remote.play().catch(() => report("Unable to play audio."));
    }
  };
  $("#chatEnd").onclick = () => stop("Call ended.");
  document.addEventListener("chat-hide", () => stop());
  void checkMedia();
  return {
    stop, receive,
    start(peer: ChatPeer, video: boolean) {
      if (active) {
        report("End your current call first.");
      } else if (!navigator.mediaDevices || !window.RTCPeerConnection) {
        report("Calls require HTTPS and a browser with media support.");
      } else {
        begin(peer, video);
      }
    },
    offline(ids: string[]) {
      if (active && ids.includes(active.peer.id)) {
        stop("The other person went offline.", false);
      }
    },
  };
}
