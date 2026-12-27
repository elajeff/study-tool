import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function NoteMarkdown({ body }: { body: string }) {
  // Obsidian only strikes through with ~~, so a single ~ stays text.
  return <ReactMarkdown skipHtml remarkPlugins={[[remarkGfm, { singleTilde: false }]]} components={{
    img: ({ src, alt }) => {
      const label = alt || "Image";
      if (typeof src === "string" && /^https?:\/\//i.test(src)) {
        return <a href={src} target="_blank" rel="noreferrer">Open image: {label}</a>;
      }
      return <span>{label} (image unavailable)</span>;
    },
  }}>{body}</ReactMarkdown>;
}
