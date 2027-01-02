import { BillingAccount } from "./Header.jsx";
import React from "react";
import { Save } from "lucide-react";
import InstallApp from "../InstallApp.jsx";
import { UpiSettings, saveReceiver } from "../Upi.jsx";
import { put as write } from "../cloud.js";
export default function ShopSettings({ shop, actions, onSaved }) {
  const { encryption } = React.useContext(BillingAccount);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        let s = saveReceiver(Object.fromEntries(new FormData(e.target)));
        if (!s) return;
        if (await write("shop", s.shop, { upiReceiver: s.receiver })) {
          onSaved(s.shop);
        }
      }}
    >
      <h1>Shop settings</h1>
      <article>
        {encryption && <p role="status">{encryption}</p>}
        <InstallApp />
        <UpiSettings />
        {actions.settings}
        <hr />
        {Object.keys(shop).map((k) => (
          <label key={k}>
            Shop {k}
            <input name={k} required={k === "name"} defaultValue={shop[k]} />
          </label>
        ))}
        <button className="primary">
          <Save />
          Save settings
        </button>
      </article>
    </form>
  );
}
