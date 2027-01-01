import CollectionDashboard from "./components/CollectionDashboard.jsx";
import { pendingCount } from "./domain/collections.js";
import OwnerGate from "./components/OwnerGate.jsx";
import QRPayments from "./components/QRPayments.jsx";
import { CustomerPay } from "./components/Checkout.jsx";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Login from "./Login.jsx";
import { get as read, put as write } from "./cloud.js";
import { useActions } from "./workflows.jsx";
import { useCustomers } from "./CustomerSearch.jsx";
import { nextNumber } from "./ledger.js";
import { money, today } from "./shared/format.js";
import { emptyBill, line } from "./domain/billing.js";
import Header, { pageLabel } from "./components/Header.jsx";
import Invoice from "./components/Invoice.jsx";
import BillHistory from "./components/BillHistory.jsx";
import ShopSettings from "./components/ShopSettings.jsx";
import BillForm from "./components/BillForm.jsx";
import DailySales from "./DailySales.jsx";
import Orders from "./Orders.jsx";
import { Payments } from "./Payments.jsx";
import "./business.css";

function App() {
  const actions = useActions(money, line);
  const [page, setPage] = useState("new");
  const [reportDate, setReportDate] = useState(today);
  const [shop, setShop] = useState(() =>
    read("shop", {
      name: "Friends Sticker and Digital",
      phone: "",
      address: "",
    }),
  );
  const [draft, setDraft] = useState(emptyBill);
  const [bills, setBills] = useState(() => read("bills", []));
  const pending = React.useMemo(() => pendingCount(bills), [bills]);
  const [view, setView] = useState(null);
  const [query, setQuery] = useState("");
  const change = (patch) => setDraft((current) => ({ ...current, ...patch }));
  const customers = useCustomers(bills, draft, change);

  function navigate(id) {
    window.dispatchEvent(new Event("billingLock"));
    setPage(id);
    setView(null);
  }
  function openBill(bill) {
    setView(bill);
    window.scrollTo(0, 0);
  }
  async function persistBills(next) {
    if (JSON.stringify(read("bills", [])) !== JSON.stringify(bills)) {
      alert("Bills changed in another tab. Refresh before saving.");
      return false;
    }
    if (!(await write("bills", next))) return false;
    setBills(next);
    return true;
  }
  async function mergeHistory(history) {
    if (!(await persistBills(history))) return false;
    setQuery("");
    return true;
  }
  async function saveBill(bill, isNew) {
    const next = isNew
      ? [bill, ...bills]
      : bills.map((old) => (old.num === bill.num ? bill : old));
    if (!(await persistBills(next))) return;
    actions.saved(bill, next);
    openBill(bill);
    if (isNew) setDraft(emptyBill());
  }
  function content() {
    if (view)
      return (
        <Invoice
          view={view}
          actions={actions}
          backLabel={pageLabel(page)}
          onBack={() => setView(null)}
          postPayment={(bill) => saveBill(bill, false)}
        />
      );
    switch (page) {
      case "sales":
        return (
          <OwnerGate label="Sales">
            <DailySales
              all={bills}
              money={money}
              date={reportDate}
              choose={setReportDate}
              today={today()}
              open={openBill}
            />
          </OwnerGate>
        );
      case "orders":
        return <Orders today={today()} money={money} />;
      case "qrPayments":
        return <QRPayments bills={bills} />;
      case "collections":
        return (
          <>
            <h1>Smart Collection</h1>
            <OwnerGate label="Collection details">
              <CollectionDashboard
                bills={bills}
                today={today()}
                money={money}
                open={openBill}
              />
            </OwnerGate>
          </>
        );
      case "payments":
        return (
          <Payments all={bills} money={money} today={today()} open={openBill} />
        );
      case "settings":
        return (
          <ShopSettings
            shop={shop}
            actions={actions}
            onSaved={(updated) => {
              setShop(updated);
              navigate("new");
            }}
          />
        );
      case "history":
        return (
          <BillHistory
            all={bills}
            q={query}
            search={setQuery}
            show={openBill}
            onMerge={mergeHistory}
          />
        );
      case "new":
        return (
          <BillForm
            draft={draft}
            change={change}
            customers={customers}
            actions={actions}
            shop={shop}
            num={nextNumber(bills)}
            show={openBill}
            onCreate={(bill) => saveBill(bill, true)}
          />
        );
    }
  }
  return (
    <>
      <Header
        page={page}
        navigate={navigate}
        shop={shop}
        pendingCollections={pending}
      />
      <main className="wrap billingPage" key={view ? "invoice" : page}>
        {content()}
      </main>
    </>
  );
}
const paymentCode = location.hash.startsWith("#pay=")
  ? location.hash.slice(5)
  : null;
createRoot(document.querySelector("#root")).render(
  paymentCode !== null ? (
    <CustomerPay code={paymentCode} />
  ) : (
    <Login>
      <App />
    </Login>
  ),
);
