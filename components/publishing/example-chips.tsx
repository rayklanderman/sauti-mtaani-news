"use client";

export function ExampleChips({ examples }: { examples: string[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5">
      {examples.map((example) => (
        <li key={example}>
          <button
            type="button"
            title={example}
            onClick={() => {
              const target = document.getElementById("instruction");
              if (target instanceof HTMLTextAreaElement) {
                target.value = example;
                target.focus();
              }
            }}
            className="border border-rule bg-cream px-2 py-1 text-left text-[11px] text-ink-muted hover:border-orange hover:text-navy"
          >
            {example.length > 90 ? `${example.slice(0, 90)}…` : example}
          </button>
        </li>
      ))}
    </ul>
  );
}
