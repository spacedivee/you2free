import { useState } from "react";
import { campus, schools, searchSchools } from "../../../shared/catalog";
export function School({
  value,
  choose,
}: {
  value: string | null;
  choose: (v: string | null) => void;
}) {
  const [query, search] = useState("");
  const [id, select] = useState(value ? campus(value)?.school : "");
  const current = schools.find((s) => s.id === id);
  const matches = searchSchools(query);
  return (
    <div className="school-picker">
      <label>
        Search schools
        <input
          placeholder="Name, campus or region"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            select("");
            choose(null);
          }}
        />
      </label>
      <label>
        CEGEP
        <select
          value={id ?? ""}
          onChange={(e) => {
            const s = schools.find((x) => x.id === e.target.value);
            select(s?.id ?? "");
            choose(s?.sites.length === 1 ? s.sites[0].id : null);
          }}
        >
          <option value="">{matches.length ? "Select a school" : "No matching schools"}</option>
          {matches.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {current && current.sites.length > 1 && (
        <label>
          Campus
          <select required value={value ?? ""} onChange={(e) => choose(e.target.value || null)}>
            <option value="">Select a campus</option>
            {current.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {(query || id) && (
        <button
          type="button"
          className="text"
          onClick={() => {
            search("");
            select("");
            choose(null);
          }}
        >
          Clear selection
        </button>
      )}
      <small>
        Missing a campus? Check the{" "}
        <a
          href="https://www.quebec.ca/en/education/cegeps-private-colleges/studying/list-colleges"
          target="_blank"
          rel="noreferrer"
        >
          Québec directory
        </a>{" "}
        or skip school setup and use your personal calendar.
      </small>
    </div>
  );
}
