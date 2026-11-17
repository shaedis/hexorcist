import { useMemo, useState, type FormEvent } from "react";
import type { JsonReport } from "@hexorcist/core";
import { FindingList } from "./components/FindingList.js";
import { HauntedHouse } from "./components/HauntedHouse.js";
import { BORING, SPOOKY } from "./copy.js";
import { defaultRoom, summarizeRooms, type RoomId } from "./house.js";
import { sampleReport } from "./sample.js";
import { summon } from "./seance.js";
import styles from "./styles/app.module.css";

export function App() {
  const [boring, setBoring] = useState(false);
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [report, setReport] = useState<JsonReport>();
  const [filesScanned, setFilesScanned] = useState(0);
  const [selected, setSelected] = useState<RoomId>("hook");
  const copy = boring ? BORING : SPOOKY;

  const rooms = useMemo(() => summarizeRooms(report?.findings ?? []), [report]);
  const room = rooms.find((r) => r.id === selected);

  function show(r: JsonReport, files: number) {
    setReport(r);
    setFilesScanned(files);
    setSelected(defaultRoom(summarizeRooms(r.findings)));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(undefined);
    setReport(undefined);
    try {
      const r = await summon(url);
      show(r.report, r.filesScanned);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function onSample() {
    setError(undefined);
    const s = sampleReport();
    show(s.report, s.filesScanned);
  }

  return (
    <div className={boring ? styles.boring : styles.spooky}>
      <main className={styles.main}>
        <header className={styles.header}>
          <h1>{copy.title}</h1>
          <label className={styles.toggle}>
            <input type="checkbox" checked={boring} onChange={(e) => setBoring(e.target.checked)} />
            Boring mode
          </label>
        </header>
        <p>{copy.subtitle}</p>

        <form onSubmit={onSubmit} className={styles.form}>
          <label htmlFor="url">GitHub URL</label>
          <input
            id="url"
            type="url"
            required
            placeholder="https://github.com/owner/repo"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" disabled={loading}>
            {loading ? copy.loading : copy.button}
          </button>
          <button type="button" onClick={onSample} disabled={loading}>
            {boring ? "Show sample report" : "Try the sample house"}
          </button>
        </form>

        <div role="status" aria-live="polite">
          {loading && <p>{copy.loading}</p>}
        </div>
        {error && (
          <p role="alert" className={styles.error}>
            Error: {error}
          </p>
        )}

        {report && (
          <section aria-labelledby="verdict" className={styles.report}>
            <h2 id="verdict">{copy.verdict[report.verdict]}</h2>
            <p>
              Possession score: {report.score} / 100. Files scanned: {filesScanned}. Findings:{" "}
              {report.findings.length}.
            </p>

            {boring ? (
              rooms
                .filter((r) => r.count > 0)
                .map((r) => (
                  <section key={r.id} aria-label={copy.room[r.id] ?? r.id}>
                    <h3>
                      {copy.room[r.id] ?? r.id} ({r.count})
                    </h3>
                    <FindingList findings={r.findings} />
                  </section>
                ))
            ) : (
              <>
                <HauntedHouse rooms={rooms} selected={selected} onSelect={setSelected} copy={copy} />
                {room && (
                  <section aria-live="polite" aria-label={`Findings in ${copy.room[room.id] ?? room.id}`}>
                    <h3>
                      {copy.room[room.id] ?? room.id}: {copy.count(room.count)}
                    </h3>
                    {room.count === 0 ? <p>Nothing was found in this room.</p> : <FindingList findings={room.findings} />}
                  </section>
                )}
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
