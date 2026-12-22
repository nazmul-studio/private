import { useEffect, useState } from "react";

function format(timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date());
}

// Rendered after hydration only: the server's clock would not match the browser's.
export function LocalClock({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState<string | null>(null);
  useEffect(() => {
    setTime(format(timeZone));
    const id = window.setInterval(() => setTime(format(timeZone)), 10_000);
    return () => window.clearInterval(id);
  }, [timeZone]);
  return <span className="tabular-nums">({time ?? "--:--"})</span>;
}
