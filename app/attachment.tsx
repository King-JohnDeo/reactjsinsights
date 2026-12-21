import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { documentTypes, type DocumentType } from "@/server/document-types";
import type { Row } from "@/server/db";
import {
  Fingerprint,
  CarFront,
  BookOpen,
  Vote,
  CreditCard,
  Check,
  Camera,
  ChevronLeft,
  ChevronRight,
  IdCard,
  Upload,
  X,
} from "lucide-react";
import { prepareCameraPhoto } from "./prepare-camera-photo";

const icons = {
  Aadhaar: Fingerprint,
  "Driving licence": CarFront,
  Passport: BookOpen,
  "Voter ID": Vote,
  "PAN card": CreditCard,
  "Other ID": IdCard,
};
type Photo = {
  src: string;
  type: DocumentType | "Unsorted";
  file?: File;
};
export default function Attachment({
  target,
  guest,
  records,
  onSaved,
}: {
  target: string;
  guest: string;
  records: Row[];
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  const urls = useRef(new Set<string>());
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<Photo[]>([]);
  const [type, setType] = useState<Photo["type"]>();
  const [selected, select] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const url = "/api/v1/images?id=" + encodeURIComponent(target);
  const [removed, setRemoved] = useState<string[]>([]);
  const saved = new Map<string, Photo>();
  for (const r of records) {
    if (r.name === "Document removed" && r.documentId) {
      saved.delete(r.documentId);
      continue;
    }
    const legacy =
      r.name === "Image updated" || r.name === "Document type updated";
    if (!legacy && r.name !== "Document added" && r.name !== "Document updated")
      continue;
    const id = legacy ? "legacy" : r.documentId || r.id;
    const src =
      url + (legacy ? "" : "&view=document&photo=" + id) + "&v=" + r.id;
    saved.set(id, { src, type: r.documentType ?? "Unsorted" });
  }
  const files = [...saved.values()].filter((p) => !removed.includes(p.src));
  const categories: Photo["type"][] = [...documentTypes];
  if (files.some((p) => p.type === "Unsorted")) categories.push("Unsorted");
  const all = [...files, ...drafts];
  const photos = all.filter((p) => p.type === type);
  const active = photos.find((p) => p.src === selected) ?? photos[0];
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const index = photos.indexOf(active);
  function navigate(step: number) {
    if (busy || photos.length < 2) return;
    select(photos[(index + step + photos.length) % photos.length].src);
  }
  useEffect(() => {
    const list = strip.current;
    const thumb = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!list || !thumb) return;
    const item = thumb.getBoundingClientRect(),
      bounds = list.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right)
      list.scrollLeft +=
        item.left - bounds.left + (item.width - bounds.width) / 2;
  }, [active?.src, open]);
  const canAdd = type && type !== "Unsorted";
  useEffect(() => {
    const pool = urls.current;
    return () => {
      for (const src of pool) URL.revokeObjectURL(src);
      pool.clear();
    };
  }, []);
  function discard(src: string) {
    URL.revokeObjectURL(src);
    urls.current.delete(src);
    setDrafts((prev) => prev.filter((d) => d.src !== src));
  }
  async function remove(photo: Photo, index: number) {
    if (busy) return;
    if (photo.file) {
      discard(photo.src);
      return;
    }
    if (
      !confirm(
        "Permanently delete " +
          photo.type +
          " image " +
          (index + 1) +
          " for " +
          guest +
          "?",
      )
    )
      return;
    setBusy("Deleting image…");
    setError("");
    try {
      const endpoint = new URL(photo.src, window.location.origin);
      endpoint.searchParams.set("view", "document");
      if (!endpoint.searchParams.has("photo"))
        endpoint.searchParams.set("photo", "legacy");
      const result = await fetch(endpoint, { method: "DELETE" });
      if (!result.ok) throw Error();
      setRemoved((prev) => [...prev, photo.src]);
      if (photo.type === "Unsorted") setType(undefined);
      if (selected === photo.src) select("");
      onSaved();
    } catch {
      setError("Couldn’t delete this image. Please try again.");
    } finally {
      setBusy("");
    }
  }
  async function choose(input: HTMLInputElement, capture = false) {
    const chosen = Array.from(input.files ?? []);
    input.value = "";
    if (!chosen.length || !canAdd) return;
    setBusy("Preparing preview…");
    setError("");
    try {
      const images = capture
        ? [await prepareCameraPhoto(chosen[0], "document.jpg")]
        : chosen;
      if (!dialog.current?.open) return;
      const next = images
        .filter(
          (file) =>
            ["image/jpeg", "image/png"].includes(file.type) &&
            file.size > 0 &&
            file.size <= 3000000,
        )
        .map((file) => {
          const src = URL.createObjectURL(file);
          urls.current.add(src);
          return { src, type, file };
        });
      if (next.length !== images.length)
        setError(
          "Skipped unsupported images. Use JPEG or PNG up to 3 MB each.",
        );
      if (next.length) {
        setDrafts((prev) => [...prev, ...next]);
        select(next[0].src);
      }
    } catch {
      setError("Couldn’t prepare this photo. Try another image.");
    } finally {
      setBusy("");
    }
  }
  async function save() {
    if (busy) return;
    setError("");
    try {
      for (const [i, photo] of drafts.entries()) {
        setBusy("Saving " + (i + 1) + " of " + drafts.length + "…");
        const res = await fetch(url + "&view=document", {
          method: "PUT",
          headers: { "X-PG-Document-Type": photo.type },
          body: photo.file,
        });
        if (!res.ok) throw Error();
        discard(photo.src);
      }
      dialog.current?.close();
    } catch {
      setError(
        "Upload stopped. Only unsaved images remain marked New. Try again.",
      );
    } finally {
      onSaved();
      setBusy("");
    }
  }
  function close() {
    if (
      !busy &&
      (!drafts.length || confirm("Discard unsaved document images?"))
    )
      dialog.current?.close();
  }
  return (
    <>
      <button
        className="identity-card"
        onClick={() => {
          setType(files[0]?.type);
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <IdCard aria-hidden="true" />
        <span>
          Identity documents
          <small>
            {files.length
              ? Array.from(new Set(files.map((p) => p.type))).join(" · ") +
                " · " +
                files.length +
                (files.length === 1 ? " image" : " images")
              : "Add photos or scans"}
          </small>
        </span>
        <ChevronRight aria-hidden="true" />
      </button>
      <dialog
        className="photo-viewer identity-viewer"
        ref={dialog}
        aria-label="Identity documents"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClose={() => {
          setOpen(false);
          setDrafts([]);
          select("");
          setError("");
          for (const src of urls.current) URL.revokeObjectURL(src);
          urls.current.clear();
        }}
      >
        <header>
          <div>
            <b>Identity documents</b>
            <small>{guest}</small>
          </div>
          <button
            aria-label="Close documents"
            disabled={!!busy}
            onClick={close}
          >
            <X />
          </button>
        </header>
        <fieldset className="document-types" disabled={!!busy}>
          <legend>Document type</legend>
          {categories.map((value) => {
            const Icon = value === "Unsorted" ? IdCard : icons[value];
            const count = all.filter((p) => p.type === value).length;
            return (
              <label key={value}>
                <input
                  type="radio"
                  name="documentType"
                  value={value}
                  aria-label={value}
                  checked={type === value}
                  onChange={() => {
                    setType(value);
                    select("");
                    setError("");
                  }}
                />
                <Icon aria-hidden="true" />
                {value}
                {type === value && <Check aria-hidden="true" />}
                {count > 0 && <span className="doc-count">{count}</span>}
              </label>
            );
          })}
        </fieldset>
        <input
          hidden
          multiple
          type="file"
          ref={picker}
          accept="image/jpeg,image/png"
          onChange={(e) => choose(e.currentTarget)}
        />
        <input
          hidden
          type="file"
          ref={camera}
          accept="image/*"
          capture="environment"
          onChange={(e) => choose(e.currentTarget, true)}
        />
        {open && type && (
          <>
            {canAdd && (
              <div className="identity-tools">
                <button
                  disabled={!!busy}
                  onClick={() => picker.current?.click()}
                >
                  <Upload />
                  Add images
                </button>
                <button
                  className="room-camera"
                  disabled={!!busy}
                  onClick={() => camera.current?.click()}
                >
                  <Camera />
                  Take photo
                </button>
              </div>
            )}
            {active && (
              <div
                className="document-carousel"
                role="group"
                aria-label={type + " images"}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.preventDefault();
                    navigate(e.key === "ArrowRight" ? 1 : -1);
                  }
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  swipe.current =
                    e.touches.length === 1
                      ? { x: t.clientX, y: t.clientY }
                      : null;
                }}
                onTouchCancel={() => {
                  swipe.current = null;
                }}
                onTouchEnd={(e) => {
                  const start = swipe.current;
                  swipe.current = null;
                  if (!start || e.touches.length) return;
                  const touch = e.changedTouches[0],
                    dx = touch.clientX - start.x,
                    dy = touch.clientY - start.y;
                  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5)
                    navigate(dx < 0 ? 1 : -1);
                }}
              >
                <Image
                  key={"preview:" + active.src}
                  unoptimized
                  className="photo-full"
                  src={active.src}
                  width={1800}
                  height={1200}
                  alt={type + " document preview"}
                  onError={() => setError("Couldn’t display this image.")}
                />
                {photos.length > 1 && (
                  <div className="document-nav">
                    <button
                      type="button"
                      disabled={!!busy}
                      aria-label="Previous image"
                      onClick={() => navigate(-1)}
                    >
                      <ChevronLeft />
                    </button>
                    <span aria-live="polite" aria-atomic="true">
                      {index + 1} of {photos.length}
                    </span>
                    <button
                      type="button"
                      disabled={!!busy}
                      aria-label="Next image"
                      onClick={() => navigate(1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
              </div>
            )}
            {photos.length > 0 && (
              <div className="room-thumbs" ref={strip}>
                {photos.map((p, i) => (
                  <div className="room-thumb" key={p.src}>
                    <button
                      aria-label={type + " image " + (i + 1)}
                      aria-pressed={p === active}
                      onClick={() => select(p.src)}
                    >
                      <Image
                        unoptimized
                        width={72}
                        height={54}
                        src={p.src}
                        alt=""
                      />
                      {p.file && <span>New</span>}
                    </button>
                    <button
                      className="thumb-remove"
                      disabled={!!busy}
                      aria-label={
                        (p.file ? "Remove image " : "Delete saved image ") +
                        (i + 1)
                      }
                      onClick={() => remove(p, i)}
                    >
                      <X />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {canAdd && (
              <small>
                Choose multiple images for {type} · JPEG or PNG up to 3 MB each
              </small>
            )}
          </>
        )}
        {!type && <small>Select a document type to add images.</small>}
        {busy && <small role="status">{busy}</small>}
        {error && <p role="alert">{error}</p>}
        {drafts.length > 0 && (
          <footer>
            <small>
              {categories
                .map((value) => {
                  const n = drafts.filter((d) => d.type === value).length;
                  return n ? value + " × " + n : "";
                })
                .filter(Boolean)
                .join(" · ")}
            </small>
            <button
              className="primary"
              disabled={!!busy}
              onClick={() => save()}
            >
              {"Save " +
                drafts.length +
                (drafts.length === 1 ? " image" : " images")}
            </button>
          </footer>
        )}
      </dialog>
    </>
  );
}
