import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { tokens } from "../../styles/tokens";
import type { ArtistStatementProps } from "./ArtistStatement";
import styles from "./ArtistStatement.module.css";

export function ArtistStatement({ text, treatment = "float", previewLines, quoteSize, quoteColor = tokens.artistStatementQuote }: ArtistStatementProps) {
  const root = useRef<HTMLSpanElement>(null);
  const [preview, setPreview] = useState(text);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element || treatment !== "float" || !previewLines) return;
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      if (!width) return;
      // Measure natural inline flow so the first line still wraps around the quote.
      const sample = element.cloneNode(true) as HTMLSpanElement;
      Object.assign(sample.style, { position: "fixed", visibility: "hidden", pointerEvents: "none", width: `${width}px`, maxHeight: "none", overflow: "visible" });
      sample.setAttribute("aria-hidden", "true");
      const copy = sample.lastElementChild as HTMLElement;
      copy.textContent = text;
      element.parentElement?.appendChild(sample);
      try {
        const limit = previewLines * 20;
        if (sample.getBoundingClientRect().height <= limit + 0.5) {
          setPreview(text);
          return;
        }
        const characters = Array.from(text);
        let low = 0;
        let high = characters.length;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          copy.textContent = `${characters.slice(0, middle).join("").trimEnd()}…`;
          if (sample.getBoundingClientRect().height <= limit + 0.5) low = middle;
          else high = middle - 1;
        }
        setPreview(`${characters.slice(0, low).join("").trimEnd()}…`);
      } finally { sample.remove(); }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    document.fonts?.ready.then(() => { if (root.current === element) measure(); });
    return () => observer.disconnect();
  }, [text, treatment, previewLines, quoteSize]);
  return <span ref={root} className={`${styles.statement} ${styles[treatment]} ${previewLines ? styles.preview : ""}`} style={previewLines ? { maxHeight: previewLines * 20 } : undefined}>
    <span className={styles.quote} aria-hidden="true">
      <Icon name="quotesFill" size={quoteSize ?? (treatment === "above" ? 44 : 36)} color={quoteColor} />
    </span>
    <span className={styles.copy} style={previewLines ? { WebkitLineClamp: previewLines } : undefined}>{treatment === "float" && previewLines ? preview : text}</span>
  </span>;
}
