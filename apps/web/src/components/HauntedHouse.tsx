import type { Copy } from "../copy.js";
import { severityBorder, type RoomId, type RoomSummary } from "../house.js";
import styles from "../styles/house.module.css";

const MAX_GHOSTS_SHOWN = 5;

/** Original artwork, decorative only. Credited in docs/CREDITS.md. */
function Ghost() {
  return (
    <svg className={styles.ghost} viewBox="0 0 24 28" width="22" height="26" aria-hidden="true" focusable="false">
      <path
        d="M12 1C6 1 2 5.5 2 11v15l3.5-3 3 3 3.5-3 3.5 3 3-3L22 26V11C22 5.5 18 1 12 1z"
        fill="#e8e6f0"
        stroke="#14101f"
        strokeWidth="1.5"
      />
      <circle cx="8.5" cy="11" r="1.8" fill="#14101f" />
      <circle cx="15.5" cy="11" r="1.8" fill="#14101f" />
    </svg>
  );
}

interface Props {
  rooms: RoomSummary[];
  selected: RoomId;
  onSelect(id: RoomId): void;
  copy: Copy;
}

export function HauntedHouse({ rooms, selected, onSelect, copy }: Props) {
  return (
    <div className={styles.house} role="group" aria-label="Haunted house: one room for each kind of file">
      <div className={styles.roof} aria-hidden="true" />
      <div className={styles.rooms}>
        {rooms.map((room) => {
          const shown = Math.min(room.count, MAX_GHOSTS_SHOWN);
          return (
            <button
              key={room.id}
              type="button"
              className={styles.room}
              style={{ borderStyle: severityBorder(room.highest) }}
              aria-pressed={selected === room.id}
              onClick={() => onSelect(room.id)}
            >
              <span className={styles.roomName}>{copy.room[room.id] ?? room.id}</span>
              <span>{copy.count(room.count)}</span>
              {room.highest && (
                <span>
                  {copy.highest}: {room.highest}
                </span>
              )}
              <span className={styles.ghosts} aria-hidden="true">
                {Array.from({ length: shown }, (_, i) => (
                  <Ghost key={i} />
                ))}
                {room.count > shown && <span>+{room.count - shown}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
