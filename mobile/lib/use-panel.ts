import { createContext, useContext } from "react";
import type { PanelKind } from "./panel-policy";
export type OpenPanel = (path: string, title: string, kind?: PanelKind) => void;
export const PanelContext = createContext<OpenPanel>(() => {
  throw Error("Missing panel provider");
});
export const usePanel = () => useContext(PanelContext);
