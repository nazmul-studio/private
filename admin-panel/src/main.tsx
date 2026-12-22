import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { PanelApp } from "@/components/panel/PanelApp";
import { isSectionId, type SectionId } from "@/components/panel/nav";
import "./styles.css";

function App() {
  const start = location.hash.slice(1);
  const [section, setSection] = useState<SectionId>(isSectionId(start) ? start : "dashboard");
  return <><PanelApp section={section} onSection={(next) => { location.hash = next; setSection(next); }} /><Toaster theme="dark" position="bottom-center" /></>;
}
createRoot(document.getElementById("root")!).render(<App />);
