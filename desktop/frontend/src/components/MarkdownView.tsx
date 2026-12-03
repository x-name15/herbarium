import { ComponentChildren } from "preact";
import { DiagramBlock } from "./DiagramBlock";
import { openExternalUrl } from "../services/api";

type TMarkdownViewProps = {
  content: string;
  mermaidEnabled?: boolean;
  plantUmlUrl?: string;
  resolvedTheme?: "light" | "dark";
};

/**
 * Renders inline Markdown spans (`code`, **bold**, *italic*, and [links](url))
 * cleanly without dangerouslySetInnerHTML.
 *
 * @param text - Raw inline Markdown text.
 * @returns Array of structured Preact nodes.
 */
export function renderInlineCode(text: string): ComponentChildren[] {
  const nodes: ComponentChildren[] = [];
  const pattern =
    /(`[^`]+`|\*\*(?:[^*]|\*(?!\*))+\*\*|\*(?!\s)[^*]+(?<!\s)\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    keyIdx++;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`c-${keyIdx}`}
          class="font-mono text-[12px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface border border-hairline"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`b-${keyIdx}`} class="font-semibold text-on-surface">
          {renderInlineCode(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${keyIdx}`} class="italic">
          {renderInlineCode(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (linkMatch) {
        const url = linkMatch[2];
        nodes.push(
          <a
            key={`a-${keyIdx}`}
            href={url}
            onClick={(e) => {
              e.preventDefault();
              openExternalUrl(url);
            }}
            class="text-primary underline hover:opacity-80 cursor-pointer"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/**
 * Renders Herbarium Markdown sections, bullet/ordered lists, blockquotes, inline formatting,
 * and fenced code blocks safely without dangerouslySetInnerHTML.
 *
 * @param props - Raw Markdown content string.
 * @returns Structured Preact element tree.
 */
export function MarkdownView({
  content,
  mermaidEnabled = true,
  plantUmlUrl,
  resolvedTheme = "dark",
}: TMarkdownViewProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ComponentChildren[] = [];

  let i = 0;
  let sectionIdx = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      const codeBody = codeLines.join("\n");
      if (lang === "mermaid" || lang === "plantuml") {
        blocks.push(
          <DiagramBlock
            key={`diag-${i}`}
            lang={lang}
            code={codeBody}
            mermaidEnabled={mermaidEnabled}
            plantUmlUrl={plantUmlUrl}
            resolvedTheme={resolvedTheme}
          />
        );
      } else {
        blocks.push(
          <div key={`code-${i}`} class="my-3">
            {lang && (
              <div class="font-mono text-[10px] uppercase tracking-wider text-secondary bg-surface-container border border-b-0 border-hairline rounded-t-lg px-3 py-1 inline-block">
                {lang}
              </div>
            )}
            <pre
              class={`bg-surface-lowest border border-hairline ${lang ? "rounded-b-lg rounded-tr-lg" : "rounded-lg"} p-3.5 overflow-x-auto font-mono text-xs text-on-surface m-0`}
            >
              <code>{codeBody}</code>
            </pre>
          </div>
        );
      }
      continue;
    }

    if (line.trim() === "---" || line.trim() === "***") {
      blocks.push(<hr key={`hr-${i}`} class="border-0 border-t border-hairline my-4" />);
      i++;
      continue;
    }

    if (line.startsWith("# ") && !line.startsWith("## ")) {
      blocks.push(
        <h1 key={`h1-${i}`} class="font-serif text-2xl font-semibold text-on-surface mt-4 mb-2">
          {renderInlineCode(line.slice(2))}
        </h1>
      );
      i++;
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
          <h2 class="font-serif text-xl font-semibold text-primary m-0">
            {renderInlineCode(line.slice(3))}
          </h2>
        </div>
      );
      i++;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={`h3-${i}`} class="font-serif text-lg font-medium text-on-surface mt-4 mb-1.5">
          {renderInlineCode(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          class="border-l-2 border-primary/50 pl-4 py-1 my-3 font-serif italic text-base text-on-surface-variant"
        >
          {renderInlineCode(quoteLines.join(" "))}
        </blockquote>
      );
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].startsWith("- ") || lines[i].startsWith("* "))) {
        items.push(lines[i].slice(2));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          class="list-disc pl-5 space-y-2 text-sm leading-relaxed text-on-surface-variant my-2.5"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineCode(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          class="list-decimal pl-5 space-y-2 text-sm leading-relaxed text-on-surface-variant my-2.5"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineCode(item)}</li>
          ))}
        </ol>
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
      !/^\d+\.\s+/.test(lines[i]) &&
      !lines[i].startsWith("```") &&
      lines[i].trim() !== "---" &&
      lines[i].trim() !== "***"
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
