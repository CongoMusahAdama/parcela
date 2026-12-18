"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState = "off" | "starting" | "live" | "blocked" | "unsupported";

/**
 * The phone's front camera, shown live in the app (not the phone's camera app),
 * so the rider can follow the face-check prompts while it records.
 */
export function useFrontCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("off");

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState((s) => (s === "live" || s === "starting" ? "off" : s));
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return false;
    }
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setState("live");
      return true;
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setState(name === "NotAllowedError" || name === "SecurityError" ? "blocked" : "unsupported");
      return false;
    }
  }, []);

  /** A square photo from the middle of the camera picture, as a small JPEG. */
  const capture = useCallback((size = 480): string | null => {
    const v = video.current;
    if (!v || !v.videoWidth) return null;
    const side = Math.min(v.videoWidth, v.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  }, []);

  // Always switch the camera off when leaving the screen.
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  return { video, state, start, stop, capture };
}

/** The live picture: mirrored like a mirror, filling its round frame. */
export function CameraView({ video, hidden }: { video: React.RefObject<HTMLVideoElement | null>; hidden?: boolean }) {
  return (
    <video
      ref={video}
      playsInline
      muted
      autoPlay
      className={hidden ? "hidden" : "absolute inset-0 size-full -scale-x-100 object-cover"}
    />
  );
}

export const CAMERA_HELP: Record<"blocked" | "unsupported", string> = {
  blocked: "Camera is blocked. Allow the camera for this app in your phone's settings, or take a selfie instead.",
  unsupported: "This phone can't show the camera here. Take a selfie instead.",
};
