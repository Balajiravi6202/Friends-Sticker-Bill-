import React from "react";
import {
  Layers,
  ReceiptText,
  ChartColumn,
  ClipboardList,
  History,
  Wallet,
  Settings,
  Store,
} from "lucide-react";
const pages = [
  { id: "new", label: "New bill", icon: ReceiptText },
  { id: "sales", label: "Sales", icon: ChartColumn },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "history", label: "History", icon: History },
  { id: "payments", label: "Payments", icon: Wallet },
  { id: "settings", label: "Settings", icon: Settings },
];
export const pageLabel = (id) => pages.find((page) => page.id === id).label;
export default function Header({ page, navigate, shop }) {
  return (
    <header>
      <div className="wrap bar">
        <strong>
          <i>
            <Layers />
          </i>
          Friends Billing
        </strong>
        <nav>
          {pages.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={page === id ? "active" : ""}
              onClick={() => navigate(id)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <span className="shop">
          <Store />
          {shop.name}
        </span>
      </div>
    </header>
  );
}
