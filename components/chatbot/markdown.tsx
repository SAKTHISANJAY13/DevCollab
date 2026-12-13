/**
 * A small Markdown renderer for assistant replies. It builds React elements, so
 * model output is always treated as text and can never inject HTML.
 */
function inline(text: string): React.ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-black/40 px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

export function Markdown({ content }: { content: string }) {
  // Odd segments are fenced code blocks (an unclosed fence while streaming included).
  return (
    <div className="space-y-2 break-words text-sm leading-relaxed">
      {content.split("```").map((segment, i) => {
        if (i % 2 === 1) {
          return (
            <pre key={i} className="overflow-x-auto rounded-lg border border-border bg-black/40 p-3 font-mono text-xs">
              <code>{segment.replace(/^[\w+-]*\n/, "").replace(/\n$/, "")}</code>
            </pre>
          );
        }
        return segment
          .split("\n")
          .filter((line) => line.trim())
          .map((line, j) => {
            const heading = /^#{1,6}\s+(.*)/.exec(line);
            if (heading) return <p key={`${i}-${j}`} className="font-semibold">{inline(heading[1])}</p>;
            const item = /^\s*(?:[-*]|(\d+\.))\s+(.*)/.exec(line);
            if (item) {
              return (
                <p key={`${i}-${j}`} className="flex gap-2 pl-1">
                  <span className="text-muted-foreground">{item[1] ?? "•"}</span>
                  <span className="min-w-0">{inline(item[2])}</span>
                </p>
              );
            }
            return <p key={`${i}-${j}`}>{inline(line)}</p>;
          });
      })}
    </div>
  );
}
