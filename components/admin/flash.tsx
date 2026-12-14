export function Flash({ saved, error }: { saved?: boolean; error?: string }) {
  if (!error && !saved) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={
        error
          ? "border-l-4 border-red-400 bg-red-50 px-3 py-2 text-[13px] text-red-800"
          : "border-l-4 border-orange bg-cream px-3 py-2 text-[13px] text-navy"
      }
    >
      {error ?? "Changes saved."}
    </p>
  );
}
