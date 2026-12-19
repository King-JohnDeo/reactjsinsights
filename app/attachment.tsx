import { useState } from "react";
export default function Attachment({
  target,
  title,
}: {
  target: string;
  title: string;
}) {
  const url = "/api/v1/images?id=" + target;
  const [note, set] = useState("");
  return (
    <details>
      <summary>{title}</summary>
      <a href={url} target="_blank" rel="noopener noreferrer">
        View saved image
      </a>
      <label>
        Add or replace · JPEG or PNG up to 3 MB
        <input
          type="file"
          accept="image/jpeg,image/png"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (
              !file ||
              !confirm("Save this image and replace any previous copy?")
            )
              return;
            set("Uploading…");
            try {
              if (
                file.size > 3000000 ||
                !(await fetch(url, { method: "PUT", body: file })).ok
              )
                throw Error();
              set("Saved");
            } catch {
              set("Upload failed. Check image size and format.");
            }
          }}
        />
      </label>
      <small role="status">{note}</small>
    </details>
  );
}
