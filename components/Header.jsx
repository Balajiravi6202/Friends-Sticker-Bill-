import ShopAssistant from "./ShopAssistant.jsx";
import React from "react";
import {
  RefreshCw,
  Cloud,
  CloudOff,
  Import,
  LogOut,
  Download,
  LayoutGrid,
  X,
  QrCode,
  ReceiptText,
  ChartColumn,
  ClipboardList,
  History,
  HandCoins,
  Wallet,
  Settings,
  Store,
} from "lucide-react";
import "./header.css";
export const BillingAccount = React.createContext(null);
const pages = [
  { id: "new", label: "New bill", icon: ReceiptText },
  { id: "qrPayments", label: "QR Payments", short: "QR Pay", icon: QrCode },
  { id: "sales", label: "Sales", icon: ChartColumn },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "history", label: "History", icon: History },
  { id: "payments", label: "Payments", icon: Wallet },
  { id: "collections", label: "Smart Collection", icon: HandCoins },
  { id: "settings", label: "Settings", icon: Settings },
];
export const pageLabel = (id) => pages.find((page) => page.id === id).label;
function AccountActions({ account }) {
  const { local, busy, site, refresh, backup, signOut, importData } = account;
  if (local)
    return (
      <button onClick={backup}>
        <Download />
        Backup data
      </button>
    );
  return (
    <>
      <button
        disabled={busy}
        title="Refresh"
        aria-label="Refresh"
        onClick={refresh}
      >
        <RefreshCw className={busy ? "rotating" : ""} />
        <span>Refresh</span>
      </button>
      <button title="Import" aria-label="Import" onClick={importData}>
        <Import />
        <span>Import</span>
      </button>
      {site ? (
        <a
          href="/signout-with-chatgpt?return_to=%2F"
          target="_top"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut />
          <span>Sign out</span>
        </a>
      ) : (
        <button
          disabled={busy}
          title="Sign out"
          aria-label="Sign out"
          onClick={signOut}
        >
          <LogOut />
          <span>Sign out</span>
        </button>
      )}
    </>
  );
}
export default function Header({
  page,
  navigate,
  shop,
  pendingCollections = 0,
}) {
  const account = React.useContext(BillingAccount);
  const [expanded, setExpanded] = React.useState(false);
  const more = React.useRef(null);
  const isExtra = pages.slice(4).some((entry) => entry.id === page);
  const status = account.local
    ? "Local · No cloud sync"
    : account.pending
      ? "Updates available"
      : "Cloud · Owner";
  function tab({ id, label, short, icon: Icon }) {
    const count = id === "collections" ? pendingCollections : 0;
    return (
      <button
        key={id}
        aria-label={count ? label + " · " + count + " pending" : label}
        aria-current={page === id ? "page" : undefined}
        onClick={() => {
          setExpanded(false);
          navigate(id);
        }}
      >
        {count > 0 ? (
          <span className="pendingIcon">
            <Icon aria-hidden="true" />
            <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
          </span>
        ) : (
          <Icon aria-hidden="true" />
        )}
        {short ? (
          <>
            <span className="longLabel">{label}</span>
            <span className="shortLabel">{short}</span>
          </>
        ) : (
          label
        )}
      </button>
    );
  }
  return (
    <header className="billingHead">
      <div className="brandBand">
        <svg
          className="inkLines"
          viewBox="0 0 600 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Array.from({ length: 18 }, (_, index) => (
            <path
              key={index}
              d={`M0 ${114 + index * 4} C210 132 223 ${-114 + index * 8} 384 ${10 + index * 5} S530 130 620 ${-80 + index * 6}`}
            />
          ))}
        </svg>
        <div className="wrap brandRow">
          <img src="/icon.svg" width="50" height="50" alt="" />
          <div className="brandText">
            <strong>Friends Billing</strong>
            <span
              className={
                account.pending || account.local
                  ? "cloudState attention"
                  : "cloudState"
              }
            >
              {account.local ? <CloudOff /> : <Cloud />}
              {status}
            </span>
          </div>
          <span className="shopName">
            <Store />
            {shop.name}
          </span>
          <div className="accountActions">
            <AccountActions account={account} />
          </div>
        </div>
      </div>
      <nav
        className="wrap billNav"
        aria-label="Billing"
        onKeyDown={(event) => {
          if (event.key === "Escape" && expanded) {
            setExpanded(false);
            more.current.focus();
          }
        }}
      >
        {pages.slice(0, 4).map(tab)}
        <button
          ref={more}
          className="morePages"
          aria-expanded={expanded}
          aria-controls="moreBilling"
          data-selected={isExtra}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X /> : <LayoutGrid />}
          {expanded
            ? "Close"
            : page === "collections"
              ? "More"
              : isExtra
                ? pageLabel(page)
                : "More"}
        </button>
        <div id="moreBilling" className={expanded ? "expanded" : ""}>
          {pages.slice(4).map(tab)}
        </div>
      </nav>
      <ShopAssistant pending={account.pending} />
    </header>
  );
}
