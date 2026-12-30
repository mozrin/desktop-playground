"use strict";

function createChatCalls(report: (text: string) => void, show: (peer: ChatPeer) => void) {
  const panel = $("#chatCall");
  const status = $("#chatCallStatus");
  const remote = $<HTMLVideoElement>("#chatRemote");
  const local = $<HTMLVideoElement>("#chatLocal");
  const media = $(".chat-media");
  const answer = $("#chatAnswer");
  const mute = $("#chatMute");
  const camera = $("#chatCamera");
  const end = $("#chatEnd");
  type Call = {
    peer: ChatPeer;
    id: string;
    video: boolean;
    offer?: string;
    stream?: MediaStream;
    connection?: RTCPeerConnection;
    timer: number;
  };
  let active: Call | undefined;

  async function signal(call: Call, kind: string, value = "") {
    const result = await desktopSession.request("send", {
      to: call.peer.id, kind, call: call.id, value,
    });
    if (result.error || result.expired) {
      throw new Error("Call unavailable");
    }
  }

  function stop(message = "", notify = true) {
    const call = active;
    if (!call) {
      return;
    }
    active = undefined;
    clearTimeout(call.timer);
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

  function begin(peer: ChatPeer, video: boolean, incoming?: ChatEvent) {
    const call: Call = {
      peer, video, id: incoming?.call ?? crypto.randomUUID(), offer: incoming?.value,
      timer: window.setTimeout(() => stop("Call timed out."), 45000),
    };
    active = call;
    report("");
    panel.hidden = false;
    media.hidden = true;
    mute.hidden = camera.hidden = true;
    answer.hidden = !incoming;
    end.textContent = incoming ? "Decline" : "End call";
    status.textContent = (incoming ? "Incoming " : "Starting ") +
      (video ? "video" : "voice") + " call · " + peer.name;
    return call;
  }

  async function connect(call: Call) {
    answer.hidden = true;
    end.textContent = "End call";
    status.textContent = "Connecting · " + call.peer.name;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: call.video });
      if (active !== call) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      call.stream = stream;
      mute.hidden = false;
      mute.textContent = "Mute";
      camera.hidden = !call.video;
      camera.textContent = "Camera off";
      media.hidden = !call.video;
      local.srcObject = call.video ? stream : null;
      const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
      call.connection = pc;
      pc.ontrack = event => {
        if (active === call) {
          remote.srcObject = event.streams[0];
          void remote.play().catch(() => report("Tap the call to play audio."));
        }
      };
      pc.onconnectionstatechange = () => {
        if (active !== call) {
          return;
        }
        if (pc.connectionState === "connected") {
          clearTimeout(call.timer);
          status.textContent = (call.video ? "Video" : "Voice") + " call · " + call.peer.name;
        } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
          stop("Call disconnected.");
        }
      };
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }
      if (call.offer) {
        await pc.setRemoteDescription({ type: "offer", sdp: call.offer });
      }
      await pc.setLocalDescription();
      if (pc.iceGatheringState !== "complete") {
        await new Promise<void>(resolve => {
          const timeout = setTimeout(resolve, 5000);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") {
              clearTimeout(timeout);
              resolve();
            }
          };
        });
      }
      if (active === call && pc.localDescription) {
        await signal(call, call.offer ? "answer" : call.video ? "video" : "voice", pc.localDescription.sdp);
        if (active === call && !call.offer && !pc.remoteDescription) {
          status.textContent = "Calling " + call.peer.name + "…";
        }
      }
    } catch {
      if (active === call) {
        stop(call.stream ? "Unable to connect the call." : call.video ?
          "Allow microphone and camera access to call." : "Allow microphone access to call.");
      }
    }
  }

  function receive(event: ChatEvent) {
    if (event.kind === "voice" || event.kind === "video") {
      if (active) {
        void signal({ peer: event.from, id: event.call, video: false, timer: 0 }, "end").catch(() => {});
        return;
      }
      show(event.from);
      begin(event.from, event.kind === "video", event);
    } else if (active && active.id === event.call && active.peer.id === event.from.id) {
      const call = active;
      if (event.kind === "end") {
        stop("Call ended.", false);
      } else if (event.kind === "answer" && !call.offer) {
        void call.connection?.setRemoteDescription({ type: "answer", sdp: event.value }).catch(() => {
          if (active === call) {
            stop("Unable to connect the call.");
          }
        });
      }
    }
  }

  answer.onclick = () => {
    if (active && !active.stream) {
      void connect(active);
    }
  };
  mute.onclick = () => {
    const track = active?.stream?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      mute.textContent = track.enabled ? "Mute" : "Unmute";
    }
  };
  camera.onclick = () => {
    const track = active?.stream?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      camera.textContent = track.enabled ? "Camera off" : "Camera on";
    }
  };
  status.onclick = () => {
    if (remote.srcObject) {
      void remote.play().catch(() => report("Unable to play audio."));
    }
  };
  end.onclick = () => stop("Call ended.");
  document.addEventListener("chat-hide", () => stop());
  return {
    stop, receive,
    start(peer: ChatPeer, video: boolean) {
      if (active) {
        report("End your current call first.");
      } else if (!navigator.mediaDevices || !window.RTCPeerConnection) {
        report("Calls require HTTPS and a browser with media support.");
      } else {
        void connect(begin(peer, video));
      }
    },
    offline(ids: string[]) {
      if (active && ids.includes(active.peer.id)) {
        stop("The other person signed out.", false);
      }
    },
  };
}
