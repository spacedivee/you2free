(() => {
  "use strict";

  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const DAY_ALIASES = {
    Monday: ["Monday", "Mon", "Lundi", "Lun"],
    Tuesday: ["Tuesday", "Tue", "Tues", "Mardi", "Mar"],
    Wednesday: ["Wednesday", "Wed", "Mercredi", "Mer"],
    Thursday: ["Thursday", "Thu", "Thur", "Thurs", "Jeudi", "Jeu"],
    Friday: ["Friday", "Fri", "Vendredi", "Ven"],
    Saturday: ["Saturday", "Sat", "Samedi", "Sam"],
    Sunday: ["Sunday", "Sun", "Dimanche", "Dim"],
  };
  const TIME_RE = /^([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)$/i;
  const EXPLICIT_RANGE_RE = /\b([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)\s*(?:to|à|a|au|[-–—])\s*([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)\b/i;
  const CODE_RE = /\b([A-Z0-9]{3}-[A-Z0-9]{3}-[A-Z0-9]{2})\b/i;
  const SECTION_RE = /\b(?:sec|sect|section|grp|groupe)\.?\s*(?:n(?:o|º|°)\.?\s*)?(\d+)\b/i;
  const ROOM_RE = /\b(?:Classroom|Room|Salle(?:\s+de\s+(?:classe|cours))?|Local|Classe)\s*[:#-]?\s*([A-Z]\s*-\s*\d{2,4}[A-Z]?|\d{2,4}[A-Z]?)\b/i;
  const BARE_ROOM_RE = /^\s*([A-Z]\s*-\s*\d{2,4}[A-Z]?|\d{2,4}[A-Z]?)\s*$/i;
  const ROOM_LABEL_ONLY_RE = /^\s*(?:Classroom|Room|Salle(?:\s+de\s+(?:classe|cours))?|Local|Classe)\s*:?\s*$/i;

  function median(values) {
    if (!values.length) return NaN;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function minutes(value) {
    const [h, m] = String(value || "").split(":").map(Number);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return NaN;
    return h * 60 + m;
  }

  function hhmm(total) {
    const normalized = ((Math.round(total) % 1440) + 1440) % 1440;
    return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
  }

  function normalizeTextLabel(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .replace(/[.]+$/, "")
      .toLowerCase();
  }

  function normalizeTime(value) {
    const match = String(value || "").trim().match(TIME_RE);
    if (!match) return String(value || "");
    return `${String(Number(match[1])).padStart(2, "0")}:${match[2]}`;
  }

  function dayMatchesLabel(day, value) {
    const normalized = normalizeTextLabel(value);
    return (DAY_ALIASES[day] || []).some(alias => normalizeTextLabel(alias) === normalized);
  }

  function isRoomLabelOnly(value) {
    return ROOM_LABEL_ONLY_RE.test(String(value || "").trim());
  }

  function roomInfoFromLines(lines) {
    for (let index = 0; index < lines.length; index += 1) {
      const line = String(lines[index] || "").trim();
      const labelled = line.match(ROOM_RE);
      if (labelled) return { code: labelled[1].replace(/\s/g, "").toUpperCase(), lineIndex: index };

      const wrapped = `${line}\n${lines[index + 1] || ""}`.match(ROOM_RE);
      if (wrapped && wrapped.index < line.length) return { code: wrapped[1].replace(/\s/g, "").toUpperCase(), lineIndex: index + 1 };

      if (isRoomLabelOnly(line) && index + 1 < lines.length) {
        const next = String(lines[index + 1] || "").trim().match(BARE_ROOM_RE);
        if (next) return { code: next[1].replace(/\s/g, "").toUpperCase(), lineIndex: index + 1 };
      }
    }

    const joined = lines.join("\n");
    const joinedMatch = joined.match(ROOM_RE);
    if (joinedMatch) {
      const code = joinedMatch[1].replace(/\s/g, "").toUpperCase();
      const lineIndex = Math.max(0, lines.findIndex(line => String(line).toUpperCase().includes(code)));
      return { code, lineIndex };
    }

    return { code: null, lineIndex: -1 };
  }

  function groupTextLines(items, tolerance = 2.7) {
    const sorted = [...items].sort((a, b) => (a.cy - b.cy) || (a.x0 - b.x0));
    const lines = [];

    for (const item of sorted) {
      let line = lines.find(candidate => Math.abs(candidate.cy - item.cy) <= tolerance);
      if (!line) {
        line = { cy: item.cy, items: [] };
        lines.push(line);
      }
      line.items.push(item);
      line.cy = line.items.reduce((sum, current) => sum + current.cy, 0) / line.items.length;
    }

    lines.sort((a, b) => a.cy - b.cy);
    return lines.map(line => line.items
      .sort((a, b) => a.x0 - b.x0)
      .map(item => item.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim())
      .filter(Boolean);
  }

  function parseClassLines(lines) {
    const joined = lines.join("\n");
    const codeMatch = joined.match(CODE_RE);
    const sectionMatch = joined.match(SECTION_RE);
    const rangeMatch = joined.match(EXPLICIT_RANGE_RE);
    const roomInfo = roomInfoFromLines(lines);
    const codeIndex = lines.findIndex(line => CODE_RE.test(line));
    const titleLines = codeIndex >= 0 ? lines.slice(0, codeIndex) : lines.slice(0, 1);
    const title = titleLines.join(" ").trim();

    let instructor = null;
    if (roomInfo.lineIndex >= 0) {
      const instructorLines = [];
      for (const rawLine of lines.slice(roomInfo.lineIndex + 1)) {
        const line = String(rawLine || "").trim();
        if (isRoomLabelOnly(line) || EXPLICIT_RANGE_RE.test(line)) break;
        if (!line || BARE_ROOM_RE.test(line)) continue;
        instructorLines.push(line);
      }
      instructor = instructorLines.join(" ").replace(/-\s+/g, "-") || null;
    }

    const result = {
      course: title || null,
      course_code: codeMatch ? codeMatch[1].toUpperCase() : null,
      section: sectionMatch ? sectionMatch[1] : null,
      room: roomInfo.code,
      instructor,
    };

    if (rangeMatch) {
      result.explicitTime = {
        start: `${String(Number(rangeMatch[1])).padStart(2, "0")}:${rangeMatch[2]}`,
        end: `${String(Number(rangeMatch[3])).padStart(2, "0")}:${rangeMatch[4]}`,
      };
    }

    return result;
  }

  function nearestMarker(markers, y, edge) {
    let best = null;
    let bestDistance = Infinity;
    for (const marker of markers) {
      const distance = Math.abs(marker[edge] - y);
      if (distance < bestDistance) {
        best = marker;
        bestDistance = distance;
      }
    }
    return { marker: best, distance: bestDistance };
  }

  function timesFromRectangle(rect, starts, ends, rowHeight) {
    const startMatch = nearestMarker(starts, rect.y0, "y0");
    const startIndex = Math.max(0, starts.indexOf(startMatch.marker));
    const tolerance = Math.max(5, rowHeight * 0.42);

    // Strongest signal: a class cell spans an integer number of visual
    // timetable rows. Map the top to a printed start label and use the number
    // of rows to choose the matching printed end label. This is much more
    // stable for browser-printed PDFs than comparing the bottom edge directly
    // to a text baseline.
    const rowEstimate = rect.height / rowHeight;
    const roundedRows = Math.max(1, Math.round(rowEstimate));
    if (
      startMatch.distance <= tolerance * 1.5 &&
      Math.abs(rowEstimate - roundedRows) <= 0.28 &&
      startIndex + roundedRows - 1 < ends.length
    ) {
      const start = starts[startIndex].time;
      const end = ends[startIndex + roundedRows - 1].time;
      if (minutes(end) > minutes(start)) return { start, end };
    }

    const endMatch = nearestMarker(ends, rect.y1, "y1");
    const start = startMatch.marker.time;
    const end = endMatch.marker.time;

    if (startMatch.distance <= tolerance && endMatch.distance <= tolerance && minutes(end) > minutes(start)) {
      return { start, end };
    }

    // A cell bottom can also line up more closely with the next row's start
    // label than the previous row's end label. Support that geometry too.
    const nextStarts = starts
      .map((marker, index) => ({ marker, index }))
      .filter(entry => entry.index > startIndex);
    if (nextStarts.length) {
      let best = nextStarts[0];
      let bestDistance = Math.abs(best.marker.y0 - rect.y1);
      for (const entry of nextStarts.slice(1)) {
        const distance = Math.abs(entry.marker.y0 - rect.y1);
        if (distance < bestDistance) {
          best = entry;
          bestDistance = distance;
        }
      }
      const endIndex = best.index - 1;
      if (bestDistance <= tolerance * 1.5 && endIndex >= startIndex && endIndex < ends.length) {
        const candidateEnd = ends[endIndex].time;
        if (minutes(candidateEnd) > minutes(start)) return { start, end: candidateEnd };
      }
    }

    const validEnds = ends.filter(marker => marker.y1 > startMatch.marker.y0 && minutes(marker.time) > minutes(start));
    if (validEnds.length) {
      const candidate = nearestMarker(validEnds, rect.y1, "y1");
      if (candidate.distance <= tolerance * 1.8) return { start, end: candidate.marker.time };
    }

    const fallbackRows = Math.max(1, Math.floor((rect.height / rowHeight) + 0.25));
    const fallbackStart = starts[startIndex].time;
    const fallbackEndIndex = startIndex + fallbackRows - 1;
    if (fallbackEndIndex < ends.length) {
      return { start: fallbackStart, end: ends[fallbackEndIndex].time };
    }
    return { start: fallbackStart, end: hhmm(minutes(fallbackStart) + fallbackRows * 30 - 10) };
  }

  globalThis.WhosFreeParser = {parseScheduleClassLines: parseClassLines, groupScheduleLines: groupTextLines, scheduleTimesFromRectangle: timesFromRectangle};})();