import { Building2, Layers, ChevronDown, Check } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export default function PropertyPicker({
  properties,
  floor = false,
  value,
  onChange,
}: {
  floor?: boolean;
  properties: { id: string; name: string; optionLabel?: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(-1);
  const selected = properties.findIndex((p) => p.id === value);
  const name = properties[selected]?.name;
  const expanded = active >= 0;
  function close() {
    setActive(-1);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!expanded) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setActive(-1);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [expanded]);
  useEffect(() => {
    if (active < 0) return;
    const option = document.getElementById(id + "-" + active);
    option?.focus({ preventScroll: true });
    option?.scrollIntoView({ block: "nearest" });
  }, [active, id]);
  return (
    <div
      className={floor ? "floor-field" : "property-field"}
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setActive(-1);
      }}
      onKeyDown={(e) => {
        const last = properties.length - 1;
        switch (e.key) {
          case "Escape":
            if (!expanded) return;
            close();
            break;
          case "ArrowDown":
            setActive(
              expanded ? Math.min(last, active + 1) : Math.max(selected, 0),
            );
            break;
          case "ArrowUp":
            setActive(expanded ? Math.max(0, active - 1) : last);
            break;
          case "Home":
            setActive(0);
            break;
          case "End":
            setActive(last);
            break;
          default:
            return;
        }
        e.preventDefault();
      }}
    >
      <button
        type="button"
        ref={trigger}
        className={floor ? "floor-select" : "property-trigger"}
        title={name}
        aria-label={(floor ? "Choose floor: " : "Property: ") + name}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onClick={() => setActive(expanded ? -1 : Math.max(0, selected))}
      >
        {floor ? (
          <>
            <Layers aria-hidden="true" />
            <b>{name}</b>
          </>
        ) : (
          <>
            <Building2 aria-hidden="true" />
            <span>{name}</span>
          </>
        )}
        <ChevronDown aria-hidden="true" />
      </button>
      {expanded && (
        <div
          id={id}
          role="listbox"
          aria-label={floor ? "Floors" : "Properties"}
          className="property-options"
        >
          {properties.map((item, index) => (
            <button
              type="button"
              key={item.id}
              id={id + "-" + index}
              role="option"
              aria-selected={item.id === value}
              tabIndex={index === active ? 0 : -1}
              onClick={() => {
                onChange(item.id);
                close();
              }}
            >
              {item.optionLabel ?? item.name}
              {item.id === value && <Check aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
