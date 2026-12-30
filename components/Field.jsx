import React from "react";
export default function Field({
  label,
  record,
  field,
  change,
  type = "text",
  ...props
}) {
  return (
    <label>
      {label}
      <input
        type={type}
        value={record[field]}
        onChange={(event) => change({ [field]: event.target.value })}
        {...props}
      />
    </label>
  );
}
