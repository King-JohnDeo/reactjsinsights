import { prepareCameraPhoto } from "./prepare-camera-photo";
import Image from "next/image";
import { Camera, ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Row } from "@/server/db";

export function GuestAvatar({
  guest,
  preview,
  size = 36,
  fillTile = false,
}: {
  guest?: Row;
  preview?: string;
  size?: number;
  fillTile?: boolean;
}) {
  const [failed, setFailed] = useState("");
  const src =
    preview ||
    (guest?.photoVersion
      ? "/api/v1/images?view=avatar&id=" +
        encodeURIComponent(guest.id) +
        "&v=" +
        encodeURIComponent(guest.photoVersion)
      : "");
  const initials = guest?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className="guest-avatar"
      aria-hidden="true"
      style={fillTile ? undefined : { width: size, height: size }}
    >
      {src && src !== failed ? (
        <Image
          key={src}
          alt=""
          src={src}
          width={size}
          height={size}
          unoptimized
          onError={() => setFailed(src)}
        />
      ) : (
        initials || <Camera />
      )}
    </span>
  );
}

export function PhotoPicker({
  setPreparing,
  file,
  proof = false,
  guest,
  onChange,
}: {
  setPreparing?: (busy: boolean) => void;
  file: File | null;
  proof?: boolean;
  guest?: Row;
  onChange: (file: File | null) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [processing, processPhoto] = useState(false);
  useEffect(() => () => setPreparing?.(false), [setPreparing]);
  async function capture(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    const field = e.currentTarget;
    field.value = "";
    if (!chosen) return;
    setError("");
    processPhoto(true);
    setPreparing?.(true);
    try {
      const result = await prepareCameraPhoto(chosen, "receipt.jpg");
      if (field.isConnected) {
        setPreview("");
        onChange(result);
      }
    } catch {
      if (field.isConnected)
        setError(
          "Could not process this photo. Try again or attach a JPEG or PNG.",
        );
    } finally {
      if (field.isConnected) {
        processPhoto(false);
        setPreparing?.(false);
      }
    }
  }
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result));
    reader.onerror = () => setError("Could not read this photo.");
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  return (
    <div className="photo-picker">
      {proof ? (
        <span className="proof-preview">
          {file && preview ? (
            <Image
              src={preview}
              alt="Payment proof preview"
              width={82}
              height={90}
              unoptimized
            />
          ) : (
            <ImagePlus aria-hidden="true" />
          )}
        </span>
      ) : (
        <GuestAvatar
          size={60}
          guest={guest}
          preview={file ? preview : undefined}
        />
      )}
      <div>
        <b>{proof ? "Payment proof" : "Guest photo"}</b>{" "}
        <span className="guest-optional">(optional)</span>
        <small>
          {proof && "Screenshot or photo · "}JPEG or PNG · Up to 3 MB
        </small>
        <input
          hidden
          ref={input}
          type="file"
          aria-label={proof ? "Payment proof" : "Guest photo"}
          accept="image/jpeg,image/png"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = "";
            if (!chosen) return;
            if (
              !["image/jpeg", "image/png"].includes(chosen.type) ||
              chosen.size > 3000000 ||
              !chosen.size
            ) {
              setError("Choose a JPEG or PNG up to 3 MB.");
              return;
            }
            setError("");
            setPreview("");
            onChange(chosen);
          }}
        />
        {proof && (
          <input
            ref={camera}
            hidden
            type="file"
            aria-label="Camera receipt photo"
            accept="image/*"
            capture="environment"
            onChange={capture}
          />
        )}
        {processing && <small role="status">Preparing photo…</small>}
        {error && <small role="alert">{error}</small>}
      </div>
      <div className="photo-actions">
        {proof && (
          <button
            type="button"
            className="take-photo"
            disabled={processing}
            onClick={() => camera.current?.click()}
          >
            <Camera aria-hidden="true" />
            Take photo
          </button>
        )}
        <button
          type="button"
          disabled={processing}
          onClick={() => input.current?.click()}
        >
          {proof
            ? file
              ? "Replace"
              : "Attach image"
            : file || guest?.photoVersion
              ? "Change photo"
              : "Add photo"}
        </button>
        {file && (
          <button
            type="button"
            disabled={processing}
            onClick={() => {
              setPreview("");
              onChange(null);
              setError("");
            }}
          >
            {guest?.photoVersion ? "Undo" : "Remove"}
          </button>
        )}
      </div>
    </div>
  );
}
