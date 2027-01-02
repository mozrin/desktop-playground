import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";

type Details = { display: string; location: string; about: string };
export type Profile = {
  lastActive: number;
  peer: { id: string; name: string };
  digest: string;
  details: Details;
};

const directory = "/app/profiles";
const profiles = new Map<string, Profile>();
const names = new Set<string>();

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function path(profile: Profile) {
  return directory + "/" + profile.peer.id + ".json";
}

mkdirSync(directory, { recursive: true, mode: 0o700 });
for (const file of readdirSync(directory)) {
  if (file.endsWith(".json")) {
    const profile: Profile = JSON.parse(readFileSync(directory + "/" + file, "utf8"));
    // Existing profiles have no trustworthy activity history. Grant one
    // full day on migration and persist it so restarts never reset the clock.
    if (!Number.isSafeInteger(profile.lastActive)) {
      profile.lastActive = Date.now();
      write(profile);
    }
    profiles.set(profile.digest, profile);
    names.add(profile.peer.name.toLowerCase());
  }
}

function write(profile: Profile) {
  const file = path(profile);
  writeFileSync(file + ".tmp", JSON.stringify(profile), { mode: 0o600, flush: true });
  renameSync(file + ".tmp", file);
}

export function register(name: unknown) {
  if (typeof name !== "string" || !/^[A-Za-z0-9_.-]{1,24}$/.test(name)) {
    return { error: "Use 1–24 letters, numbers, dots, hyphens or underscores." };
  }
  if (names.has(name.toLowerCase())) {
    return { error: "That desktop name is already taken. Choose another." };
  }
  if (profiles.size >= 5000) {
    return { error: "The desktop is full. Please try again later." };
  }
  const token = randomUUID();
  const profile = {
    peer: { id: randomUUID(), name },
    digest: digest(token),
    lastActive: Date.now(),
    details: { display: "", location: "", about: "" },
  };
  write(profile);
  names.add(name.toLowerCase());
  profiles.set(profile.digest, profile);
  return { token, profile };
}

export function findProfile(token: unknown) {
  return typeof token === "string" ? profiles.get(digest(token)) : undefined;
}

export function saveProfile(profile: Profile, data: Record<string, unknown>) {
  const { display, location, about } = data;
  if (typeof display !== "string" || display.length > 48 ||
      typeof location !== "string" || location.length > 64 ||
      typeof about !== "string" || about.length > 280) {
    return { error: "Check the length of your profile details." };
  }
  const details = { display: display.trim(), location: location.trim(), about: about.trim() };
  write({ ...profile, details });
  profile.details = details;
  return { details };
}

export function deleteProfile(profile: Profile) {
  unlinkSync(path(profile));
  profiles.delete(profile.digest);
  names.delete(profile.peer.name.toLowerCase());
}

const idleLimit = 24 * 60 * 60 * 1000;

export function expired(profile: Profile) {
  return Date.now() - profile.lastActive >= idleLimit;
}

export function touch(profile: Profile) {
  const lastActive = Date.now();
  if (lastActive <= profile.lastActive) return;
  write({ ...profile, lastActive });
  profile.lastActive = lastActive;
}

export function sweepProfiles(discard: (profile: Profile) => void) {
  for (const profile of profiles.values()) {
    if (!expired(profile)) continue;
    try {
      discard(profile);
    } catch {
      console.error("Idle profile cleanup failed; retrying next minute.");
    }
  }
}
