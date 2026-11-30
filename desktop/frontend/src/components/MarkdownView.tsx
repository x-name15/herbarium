import { ComponentChildren } from "preact";

type TMarkdownViewProps = {
  content: string;
};

/**
 * Renders inline backtick code spans cleanly without dangerouslySetInnerHTML.
 *
 * @param text - Plain or inline-code text.
 * @returns Array of text and code elements.
 */
export function renderInlineCode(text: string): ComponentChildren[] {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          class="font-mono text-[12px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface border border-hairline"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

/**
 * Renders Herbarium Markdown sections, bullet lists, blockquotes, inline code, and fenced code blocks
 * safely without dangerouslySetInnerHTML.
 *
 * @param props - Raw Markdown content string.
 * @returns Structured Preact element tree.
 */
export function MarkdownView({ content }: TMarkdownViewProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ComponentChildren[] = [];

  let i = 0;
  let sectionIdx = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre
          key={`code-${i}`}
          class="bg-surface-lowest border border-hairline rounded-lg p-3.5 overflow-x-auto font-mono text-xs text-on-surface my-3"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    if (line.startsWith("## ")) {
      sectionIdx++;
      blocks.push(
        <div key={`h2-${i}`} class="flex items-center gap-2 mt-6 first:mt-0 mb-2.5">
          <span class="font-mono text-[11px] text-secondary uppercase">
            {String(sectionIdx).padStart(2, "0")}
          </span>
          <span class="text-outline-variant">·</span>
          <h2 class="font-serif text-xl font-semibold text-primary m-0">{line.slice(3)}</h2>
        </div>
      );
      i++;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={`h3-${i}`} class="font-serif text-lg font-medium text-on-surface mt-4 mb-1.5">
          {line.slice(4)}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          class="border-l-2 border-primary/50 pl-4 py-1 my-3 font-serif italic text-base text-on-surface-variant"
        >
          {renderInlineCode(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].startsWith("- ") || lines[i].startsWith("* "))) {
        items.push(lines[i].slice(2));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} class="list-disc pl-5 space-y-1.5 text-sm text-on-surface-variant my-2.5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineCode(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].startsWith("#") &&
      !lines[i].startsWith("> ") &&
      !lines[i].startsWith("- ") &&
      !lines[i].startsWith("* ") &&
      !lines[i].startsWith("```")
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`p-${i}`} class="text-[15px] leading-relaxed text-on-surface my-2.5">
        {renderInlineCode(paraLines.join(" "))}
      </p>
    );
  }

  return <div>{blocks}</div>;
}
