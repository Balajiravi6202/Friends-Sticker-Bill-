import React, { useId, useState } from "react";
import { mobile, mobileHint } from "./mobile.js";

export default function MobileField({ value, onChange }) {
  const id = useId();
  const [touched, touch] = useState(false);
  const invalid = !mobile(value) && (touched || !!value);
  return (
    <label>
      Phone number
      <input
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="10-digit mobile"
        aria-label="Phone number"
        aria-describedby={id}
        aria-invalid={invalid}
        required
        value={value || ""}
        ref={(input) => {
          if (input) input.setCustomValidity(mobile(value) ? "" : mobileHint);
        }}
        onChange={(event) => onChange(event.target.value)}
        onInvalid={() => touch(true)}
        onBlur={() => touch(true)}
      />
      <small id={id} style={{ color: invalid ? "#ad321b" : "#516375", lineHeight: 1.4 }}>
        {mobile(value) ? "Valid mobile format" : mobileHint}
      </small>
    </label>
  );
}
