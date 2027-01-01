import React, { useEffect, useRef } from "react";
import { send } from "../cloud.js";

const minute = 60000;
const idleLimit = 30 * minute;

export default function SessionGuard() {
  const dialog = useRef(null);
  useEffect(() => {
    const warning = dialog.current;
    let last = Date.now(), sent = last, pending = false, stopped = false;
    const channel = typeof BroadcastChannel === "function"
      ? new BroadcastChannel("friends-account")
      : null;
    function expire() {
      if (stopped) return;
      stopped = true;
      window.dispatchEvent(new Event("locked"));
    }
    async function sync() {
      if (pending || stopped || last <= sent) return;
      pending = true;
      const time = last;
      try {
        const result = await send({ action: "activity" });
        if (result.active) sent = time;
      } catch {
        // A network failure never grants extra time on the server.
      } finally {
        pending = false;
      }
    }
    function check() {
      if (stopped) return;
      const elapsed = Date.now() - last;
      if (elapsed >= idleLimit) return expire();
      if (elapsed >= idleLimit - 5 * minute && !warning.open && !document.hidden)
        warning.showModal();
      if (Date.now() - sent >= minute) sync();
    }
    function touch(event) {
      if (stopped || !event.isTrusted || document.hidden) return;
      if (Date.now() - last >= idleLimit) return expire();
      if (warning.open && event.type !== "click") return;
      last = Date.now();
      if (warning.open) warning.close();
      if (last - sent >= minute) sync();
    }
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    for (const name of events) window.addEventListener(name, touch, true);
    warning.querySelector("button").addEventListener("click", touch);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    if (channel) channel.onmessage = ({ data }) => {
      if (data === "logout") expire();
    };
    const timer = setInterval(check, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
      channel?.close();
      for (const name of events) window.removeEventListener(name, touch, true);
      warning.querySelector("button").removeEventListener("click", touch);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);
  return (
    <dialog ref={dialog} className="idleWarning" aria-labelledby="idleTitle"
      onCancel={(event) => event.preventDefault()}>
      <h2 id="idleTitle">Still working?</h2>
      <p>Inactive sessions close after 30 minutes. Continue to keep your unsaved work.</p>
      <button type="button" className="primary">Continue billing</button>
    </dialog>
  );
}
