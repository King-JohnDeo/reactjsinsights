import Image from "next/image";
import { prepareCameraPhoto } from "./prepare-camera-photo";
import { Camera, Images, ImagePlus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Draft = { file: File; src: string };
export default function RoomPhoto({
  room,
  target,
  photos,
  onSave,
  onRemove,
  children,
}: {
  room: string;
  target: string;
  photos: string[];
  onRemove: (bed: string, photo: string) => void;
  onSave: (id: string) => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const urls = useRef(new Set<string>());
  const [selected, select] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = saving || preparing;
  function appendPhotos(files: File[]) {
    const valid = files.filter(
      (f) =>
        ["image/jpeg", "image/png"].includes(f.type) &&
        f.size > 0 &&
        f.size <= 3000000,
    );
    setError(
      valid.length === files.length
        ? ""
        : "Skipped unsupported files. Use JPEG or PNG up to 3 MB each.",
    );
    const next = valid.map((file) => {
      const src = URL.createObjectURL(file);
      urls.current.add(src);
      return { file, src };
    });
    if (next.length) {
      setDrafts((prev) => [...prev, ...next]);
      select(next[0].src);
    }
  }
  const [failed, setFailed] = useState("");
  const [frame, setFrame] = useState(0);
  const count = photos.length;
  const cover = photos[frame % count] || photos[0];
  useEffect(() => {
    const card = dialog.current?.closest<HTMLElement>(".room-card");
    if (!card || open || count < 2) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    function pause() {
      window.clearInterval(timer);
      timer = undefined;
    }
    function stop() {
      pause();
      setFrame(0);
    }
    function start(event: PointerEvent) {
      if (
        event.pointerType === "touch" ||
        event.buttons !== 0 ||
        motion.matches ||
        timer !== undefined
      )
        return;
      timer = window.setInterval(() => setFrame((i) => (i + 1) % count), 1000);
    }
    card.addEventListener("pointerdown", pause);
    card.addEventListener("pointerup", start);
    card.addEventListener("pointercancel", stop);
    card.addEventListener("pointerenter", start);
    card.addEventListener("pointerleave", stop);
    motion.addEventListener("change", stop);
    return () => {
      window.clearInterval(timer);
      card.removeEventListener("pointerdown", pause);
      card.removeEventListener("pointerup", start);
      card.removeEventListener("pointercancel", stop);
      card.removeEventListener("pointerenter", start);
      card.removeEventListener("pointerleave", stop);
      motion.removeEventListener("change", stop);
    };
  }, [open, count]);
  async function remove(src: string, index: number) {
    if (saving) return;
    setError("");
    if (urls.current.has(src)) {
      discard(src);
      return;
    }
    if (
      !confirm(
        "Permanently remove photo " + (index + 1) + " from Room " + room + "?",
      )
    )
      return;
    const url = new URL(src, window.location.origin);
    const id = url.searchParams.get("id")!;
    const photo = url.searchParams.get("photo") || "legacy";
    url.searchParams.set("view", "room");
    url.searchParams.set("photo", photo);
    setSaving(true);
    try {
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) throw Error();
      onRemove(id, photo);
    } catch {
      setError("Couldn’t remove this photo. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  const visible = cover && failed !== cover;
  const slides = [...photos, ...drafts.map((d) => d.src)];
  const current = slides.includes(selected) ? selected : cover;
  useEffect(() => {
    const pool = urls.current;
    return () => {
      for (const url of pool) URL.revokeObjectURL(url);
      pool.clear();
    };
  }, []);
  function discard(src: string) {
    URL.revokeObjectURL(src);
    urls.current.delete(src);
    setDrafts((prev) => prev.filter((d) => d.src !== src));
  }
  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      for (const draft of drafts) {
        const res = await fetch(
          "/api/v1/images?id=" + encodeURIComponent(target) + "&view=room",
          { method: "PUT", body: draft.file },
        );
        if (!res.ok) throw Error();
        const { id } = await res.json();
        if (!id) throw Error();
        onSave(id);
        discard(draft.src);
      }
      dialog.current?.close();
    } catch {
      setError(
        "Upload stopped. Photos still marked New haven’t been saved. Try again or remove them.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="room-cover" data-photo={!!visible}>
        {visible && (
          <Image
            unoptimized
            fill
            key={cover}
            draggable={false}
            src={cover}
            alt=""
            onError={() => setFailed(cover)}
          />
        )}
        {children}
        <button
          className="photo-open"
          aria-label={"View photos of Room " + room}
          onClick={() => {
            select(cover || "");
            setFrame(0);
            setOpen(true);
            dialog.current?.showModal();
          }}
        >
          <span>
            {visible ? (
              <>
                <Images aria-hidden="true" />
                {frame + 1} / {photos.length}
              </>
            ) : (
              <ImagePlus aria-hidden="true" />
            )}
          </span>
        </button>
      </div>
      <dialog
        className="photo-viewer"
        ref={dialog}
        aria-label={"Room " + room + " photos"}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          for (const url of urls.current) URL.revokeObjectURL(url);
          urls.current.clear();
          setDrafts([]);
          select("");
          setError("");
          setOpen(false);
        }}
      >
        <header>
          <b>
            Room {room} ·{" "}
            {slides.length
              ? slides.indexOf(current) + 1 + " of " + slides.length
              : "Photos"}
          </b>
          <button
            disabled={busy}
            aria-label="Close gallery"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </header>
        <button
          className="photo-surface"
          disabled={busy}
          aria-label="Add room photos"
          onClick={() => picker.current?.click()}
        >
          {open && current ? (
            <Image
              key={current}
              className="photo-full"
              unoptimized
              width={1800}
              height={1200}
              src={current}
              alt={"Room " + room}
              onError={() => setError("Couldn’t display this photo.")}
            />
          ) : (
            <span className="photo-empty">
              <ImagePlus />
            </span>
          )}
        </button>
        <input
          hidden
          multiple
          disabled={busy}
          ref={picker}
          type="file"
          accept="image/jpeg,image/png"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            appendPhotos(files);
          }}
        />
        <input
          hidden
          type="file"
          ref={camera}
          accept="image/*"
          capture="environment"
          aria-label="Room camera"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setPreparing(true);
            setError("");
            try {
              const photo = await prepareCameraPhoto(file, "room.jpg");
              if (dialog.current?.open) appendPhotos([photo]);
            } catch {
              setError(
                "Couldn’t prepare this photo. Try again or select a saved JPEG or PNG.",
              );
            } finally {
              setPreparing(false);
            }
          }}
        />
        <button
          type="button"
          className="room-camera"
          disabled={busy}
          onClick={() => camera.current?.click()}
        >
          <Camera aria-hidden="true" />
          Take photo
        </button>
        {preparing && <small role="status">Preparing photo…</small>}
        <small>Select multiple photos · JPEG or PNG up to 3 MB each</small>
        {open && slides.length > 0 && (
          <div className="room-thumbs">
            <button
              type="button"
              className="thumb-add"
              disabled={busy}
              onClick={() => picker.current?.click()}
            >
              <Plus aria-hidden="true" />
              Add photos
            </button>
            {slides.map((src, i) => (
              <div className="room-thumb" key={src}>
                <button
                  aria-label={"Photo " + (i + 1)}
                  aria-pressed={src === current}
                  onClick={() => {
                    select(src);
                    setError("");
                  }}
                >
                  <Image unoptimized width={72} height={54} src={src} alt="" />
                  {i >= photos.length && <span>New</span>}
                </button>
                <button
                  className="thumb-remove"
                  disabled={busy}
                  aria-label={"Remove photo " + (i + 1)}
                  onClick={() => remove(src, i)}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {drafts.length > 0 && (
          <footer>
            <button disabled={busy} className="primary" onClick={save}>
              {saving
                ? "Saving…"
                : "Save " +
                  drafts.length +
                  (drafts.length === 1 ? " photo" : " photos")}
            </button>
          </footer>
        )}
      </dialog>
    </>
  );
}
