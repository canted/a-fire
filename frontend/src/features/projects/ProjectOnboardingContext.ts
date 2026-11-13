import { createContext, useContext } from "react";
export const ProjectOnboardingContext = createContext<(() => void) | null>(null);
export const useProjectGuide = () => useContext(ProjectOnboardingContext);
