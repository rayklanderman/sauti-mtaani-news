"use client";

import { useFormStatus } from "react-dom";

export function ResearchSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary ml-auto">
      {pending ? "Researching… please wait" : "Start research"}
    </button>
  );
}
