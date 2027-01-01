import React, { useMemo, useRef, useState } from "react";
import { HandCoins, X } from "lucide-react";
import OwnerGate from "./OwnerGate.jsx";
import CollectionDashboard from "./CollectionDashboard.jsx";
import { pendingCount } from "../domain/collections.js";
import { money, today } from "../shared/format.js";
import "./collectionLauncher.css";

export default function CollectionLauncher({ bills, open }) {
  const dialog = useRef(null);
  const [active, setActive] = useState(false);
  const count = useMemo(() => pendingCount(bills), [bills]);
  const label = "Collections · " + count + " pending";
  function show() {
    window.dispatchEvent(new Event("billingLock"));
    setActive(true);
    dialog.current.showModal();
  }
  return (
    <>
      <button
        type="button"
        className="collectionLauncher"
        onClick={show}
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
      >
        <HandCoins />
        {count > 0 && (
          <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
        )}
      </button>
      <dialog
        ref={dialog}
        className="collectionSheet"
        aria-labelledby="collectionTitle"
        onClose={() => setActive(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current.close();
        }}
      >
        <div className="collectionBody">
          <div className="collectionTitle">
            <HandCoins />
            <strong id="collectionTitle">Smart Collection Dashboard</strong>
            <button
              type="button"
              aria-label="Close collections"
              onClick={() => dialog.current.close()}
            >
              <X />
            </button>
          </div>
          {active && (
            <OwnerGate label="Collection details">
              <CollectionDashboard
                bills={bills}
                today={today()}
                money={money}
                open={(bill) => {
                  dialog.current.close();
                  open(bill);
                }}
              />
            </OwnerGate>
          )}
        </div>
      </dialog>
    </>
  );
}
