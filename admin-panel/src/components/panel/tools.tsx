// Media library and activity log.
import { useEffect, useState } from "react";

const box = "panel-card space-y-3 p-(--p-card)";
const button = "rounded-md border border-border px-3 py-2 text-xs text-foreground";
type File_ = { id: string; name: string; size: number; public: boolean };

export function Media() {
  const [files, setFiles] = useState<File_[] | null>(null);
  const [status, setStatus] = useState("");
  const load = () => fetch("/api/files").then((r) => r.json()).then((d) => setFiles(Array.isArray(d) ? d : [])).catch(() => setFiles([]));
  useEffect(() => { load(); }, []);
  const upload = async (list: FileList | null) => {
    for (const f of Array.from(list ?? [])) {
      setStatus(`Uploading ${f.name}…`);
      const r = await fetch(`/api/upload?name=${encodeURIComponent(f.name)}`, { method: "POST", headers: { "Content-Type": f.type }, body: f });
      if (!r.ok) { setStatus(`${f.name}: ${((await r.json().catch(() => ({}))) as { error?: string }).error ?? r.status}`); return; }
    }
    location.reload(); // so the image pickers see the new files too
  };
  const share = async (f: File_) => {
    const r = await fetch(`/api/public/${f.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: !f.public }) });
    if (r.ok) load(); else setStatus("Could not change");
  };
  return (
    <div className="space-y-(--p-gap)">
      <h1 className="font-display text-3xl text-foreground">Media</h1>
      <div className={box}>
        <label className="block text-sm text-foreground">Upload images (JPG, PNG, WebP, GIF, up to 10 MB)
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="mt-2 block w-full text-xs" onChange={(e) => upload(e.target.files)} />
        </label>
        <p className="text-xs text-muted-foreground">{status || "Uploads are saved in your vault without encryption. Delete files from the vault."}</p>
      </div>
      {!files && <p className="text-sm text-muted-foreground">Loading…</p>}
      <div className="grid grid-cols-2 gap-(--p-gap) lg:grid-cols-4">
        {files?.map((f) => (
          <div key={f.id} className="panel-card space-y-2 p-2">
            <img src={`/api/thumb/${f.id}`} alt={f.name} loading="lazy" className="aspect-square w-full rounded-sm object-cover" />
            <p className="truncate text-xs text-foreground">{f.name}</p>
            <p className="text-xs text-muted-foreground">{Math.round(f.size / 1024)} KB · {f.public ? "Public" : "Private"}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} onClick={() => share(f)}>{f.public ? "Make private" : "Make public"}</button>
              {f.public && <button type="button" className={button} onClick={() => navigator.clipboard.writeText(`https://itsnazmul.cv/media/${f.id}`).then(() => setStatus("Link copied"))}>Copy link</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const WHAT: Record<string, string> = { content: "site content", projects: "a project", messages: "a message", images: "home/about photo", upload: "an image", public: "image visibility" };

export function Logs() {
  const [rows, setRows] = useState<{ at: number; email: string; action: string }[] | null>(null);
  useEffect(() => { fetch("/api/logs").then((r) => r.json()).then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => setRows([])); }, []);
  const describe = (action: string) => {
    const [method = "", path = ""] = action.split(" ");
    const name = path.split("/")[2] ?? "";
    return `${method === "DELETE" ? "Deleted" : method === "POST" ? "Uploaded" : "Saved"} ${WHAT[name] ?? name}`;
  };
  return (
    <div className="space-y-(--p-gap)">
      <h1 className="font-display text-3xl text-foreground">Logs</h1>
      <div className={box}>
        {!rows ? <p className="text-sm text-muted-foreground">Loading…</p> : !rows.length && <p className="text-sm text-muted-foreground">No changes recorded yet.</p>}
        {rows?.map((r, i) => (
          <div key={i} className="border-b border-border pb-2">
            <p className="text-sm text-foreground">{describe(r.action)}</p>
            <p className="truncate text-xs text-muted-foreground">{new Date(r.at).toLocaleString()} · {r.email}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
