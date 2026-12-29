import React, { useEffect, useState } from "react";
import { HardDrive } from "lucide-react";
import { hasMeter, usage } from "./cloud.js";
import "./storage.css";

const MB = 1024 * 1024;
const limit = 512 * MB;
const size = (bytes) =>
  bytes > 0 && bytes < MB
    ? Math.ceil(bytes / 1024) + " KB"
    : (bytes / MB).toFixed(1) + " MB";

export default function Storage() {
  const [used, show] = useState(null);
  const [attempt, retry] = useState(0);
  const active = hasMeter();
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    async function update() {
      try {
        const data = await usage();
        if (mounted) show(Number.isFinite(data.used) ? data.used : -1);
      } catch {
        if (mounted) show(-1);
      }
    }
    update();
    return () => {
      mounted = false;
    };
  }, [attempt, active]);
  if (!active) return null;
  const percent = (100 * used) / limit;
  return (
    <section className="dbUsage" aria-label="Cloud storage">
      <div>
        <HardDrive size={18} />
        <strong>Cloud storage</strong>
        <span>Free · 512 MB</span>
      </div>
      {used === null ? (
        <small>Checking storage…</small>
      ) : used < 0 ? (
        <small>
          Usage unavailable.{" "}
          <button onClick={() => retry((n) => n + 1)}>Retry</button>
        </small>
      ) : (
        <>
          <progress
            aria-label="Estimated storage used"
            value={Math.min(used, limit)}
            max={limit}
          />
          <div>
            <b>
              {size(used)} used · {Math.floor(percent * 10) / 10}%
            </b>
            <span>{size(Math.max(0, limit - used))} remaining</span>
          </div>
          <small>
            Estimate for this billing database, including indexes. Atlas totals
            may differ.
          </small>
          {percent >= 80 && (
            <p role="alert">
              Storage is {percent >= 100 ? "full" : "at least 80% used"}. Export
              your bills and orders and check Atlas capacity before adding more
              records.
            </p>
          )}
        </>
      )}
    </section>
  );
}
