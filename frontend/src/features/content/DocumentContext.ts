import { createContext } from "react";
/** A Note supplies its own destination; document media never infers edit access. */
export const DocumentNoteContext = createContext<string | undefined>(undefined);

/** Entry identity follows playback independently of the asset storage owner. */
export const DocumentEntryContext = createContext<number | undefined>(undefined);
