import type { Finding } from "@hexorcist/core";
import styles from "../styles/app.module.css";

/** Plain-English findings. Shared by the Haunted House and boring mode. */
export function FindingList({ findings }: { findings: Finding[] }) {
  return (
    <ul className={styles.findings}>
      {findings.map((f, i) => (
        <li key={`${f.ruleId}-${f.file}-${f.line ?? 0}-${i}`}>
          <strong>
            {f.ruleId} · Severity: {f.severity}
          </strong>
          <div>
            {f.file}
            {f.line ? `:${f.line}` : ""}
          </div>
          <p>{f.message}</p>
          {f.evidence && <pre>{f.evidence}</pre>}
          <p>
            <em>Fix:</em> {f.fix}
          </p>
        </li>
      ))}
    </ul>
  );
}
