import OwnerGate from "./OwnerGate.jsx";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MessagesSquare,
  IndianRupee,
  Wallet,
  Truck,
  Trophy,
  ArrowUp,
  X,
  Trash2,
} from "lucide-react";
import { get, ordersKey } from "../cloud.js";
import { today } from "../shared/format.js";
import { answer } from "../domain/shopAssistant.js";
import "./assistant.css";

const prompts = [
  [IndianRupee, "Collection", "இன்னைக்கு collection எவ்வளவு?"],
  [Wallet, "Balance", "யாரெல்லாம் balance வெச்சிருக்காங்க?"],
  [Truck, "Delivery", "நாளைக்கு delivery என்ன இருக்கு?"],
  [Trophy, "Top service", "இந்த வாரம் அதிகம் விற்ற service எது?"],
];

function Result({ item }) {
  const [limit, more] = useState(5);
  const { title, when, value, note, rows = [] } = item.result;
  return (
    <div className="saTurn">
      <div className="saQuestion">{item.question}</div>
      <div className="saReply">
        <div className="saLabel">{title}</div>
        {when && <time>{when}</time>}
        {value && <div className="saAmount">{value}</div>}
        {rows.slice(0, limit).map(([name, detail, total], i) => (
          <div className="saRow" key={i}>
            <div>
              {name}
              {detail && <small>{detail}</small>}
            </div>
            <b>{total}</b>
          </div>
        ))}
        {rows.length > limit && (
          <button type="button" onClick={() => more(limit + 10)}>
            மேலும் காட்டு ({rows.length - limit})
          </button>
        )}
        <small>{note}</small>
      </div>
    </div>
  );
}

export default function ShopAssistant({ pending }) {
  const dialog = useRef(null),
    scroll = useRef(null),
    input = useRef(null);
  const [turns, setTurns] = useState([]);
  const [text, edit] = useState("");
  useEffect(() => {
    if (turns.length)
      scroll.current.scrollTop = scroll.current.lastElementChild.offsetTop - 12;
  }, [turns]);
  function ask(question) {
    if (!question.trim()) return;
    window.dispatchEvent(new Event("billingLock"));
    let result;
    try {
      result = answer(question, {
        day: today(),
        bills: get("bills", []),
        orders: get(ordersKey, []),
      });
    } catch {
      result = {
        title: "பதிவுகளைப் படிக்க முடியவில்லை",
        note: "Refresh செய்து மீண்டும் முயற்சி செய்யுங்க.",
      };
    }
    setTurns((old) => [
      ...old.slice(-14),
      { question, result, id: crypto.randomUUID() },
    ]);
    edit("");
    input.current.blur();
  }
  return (
    <>
      <button
        type="button"
        className="saLauncher"
        aria-label="Assistant"
        title="Assistant"
        aria-haspopup="dialog"
        onClick={() => {
          window.dispatchEvent(new Event("billingLock"));
          dialog.current.showModal();
        }}
      >
        <MessagesSquare aria-hidden="true" />
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="saDialog"
          aria-labelledby="saTitle"
          onClose={() => {
            setTurns([]);
            edit("");
          }}
        >
          <div className="saLayout">
            <div className="saBar">
              <div className="saIcon">
                <MessagesSquare />
              </div>
              <div>
                <div id="saTitle">Shop Assistant</div>
                <small>
                  {pending
                    ? "Updates available · Refresh billing"
                    : "Saved bills & orders · IST"}
                </small>
              </div>
              {turns.length > 0 && (
                <button aria-label="Clear chat" onClick={() => setTurns([])}>
                  <Trash2 />
                </button>
              )}
              <button
                aria-label="Close assistant"
                onClick={() => dialog.current.close()}
              >
                <X />
              </button>
            </div>
            <div ref={scroll} className="saBody" role="log" aria-live="polite">
              {!turns.length ? (
                <div className="saIntro">
                  <div className="saHello">வணக்கம்!</div>
                  <div>கடை கணக்கு பற்றி என்ன தெரிஞ்சுக்கணும்?</div>
                  <div className="saPrompts">
                    {prompts.map(([Icon, label, q]) => (
                      <button key={label} onClick={() => ask(q)}>
                        <Icon />
                        <span>{label}</span>
                        {q}
                      </button>
                    ))}
                  </div>
                  <small>தமிழ் · Tanglish · English</small>
                  <small>“Nethu UPI collection” · “This month sales”</small>
                </div>
              ) : (
                turns.map((t) =>
                  t.result.value && t.result.title !== "டெலிவரி" ? (
                    <OwnerGate key={t.id} label={t.result.title}>
                      <Result item={t} />
                    </OwnerGate>
                  ) : (
                    <Result item={t} key={t.id} />
                  )
                )
              )}
            </div>
            <div className="saBottom">
              {turns.length > 0 && (
                <div className="saShortcuts">
                  {prompts.map(([, label, q]) => (
                    <button key={label} onClick={() => ask(q)}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(text);
                }}
              >
                <input
                  ref={input}
                  aria-label="Ask about your shop"
                  autoComplete="off"
                  value={text}
                  placeholder="உங்க கேள்வி…"
                  maxLength={200}
                  onChange={(e) => edit(e.target.value)}
                />
                <button aria-label="Send question" disabled={!text.trim()}>
                  <ArrowUp />
                </button>
              </form>
            </div>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
