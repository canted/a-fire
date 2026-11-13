import { useEntryCardTreatment } from "./homeProjectStyles";
import { Children, type ReactNode } from "react";
import mosaic from "../../styles/mediaMosaic.module.css";
import styles from "./HomeProjectTiles.module.css";

/** Room tasks use the same browser mosaic and frame as Project entries. */
export function HomeRoomTiles({ children }: { children: ReactNode }) {
  const treatment = useEntryCardTreatment();
  return <div className={styles.frame} data-testid="home-room-tiles" data-card-treatment={treatment}>
    <div className={`${mosaic.grid} ${styles.tiles}`}>
      {Children.toArray(children).map((child, index) => <div key={index} className={styles.tile}>{child}</div>)}
    </div>
  </div>;
}
