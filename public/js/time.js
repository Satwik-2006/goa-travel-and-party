// Pure IST (Asia/Kolkata, UTC+05:30) real-time schedule & countdown helpers

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function getIstParts(date = new Date()) {
  const istMs = date.getTime() + IST_OFFSET_MS;
  const d = new Date(istMs);
  const hours = d.getUTCHours();
  const minutes = d.getUTCMinutes();
  const seconds = d.getUTCSeconds();
  const dayIdx = d.getUTCDay();
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return {
    year,
    month,
    day,
    dayIdx,
    weekday: WEEKDAYS[dayIdx],
    weekdayLabel: WEEKDAY_LABELS[dayIdx],
    hours,
    minutes,
    seconds,
    totalMins: hours * 60 + minutes,
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    clockStr: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
    shortClock: format12h(hours, minutes),
    monthDay: d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }),
  };
}

export function format12h(h, m = 0) {
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function parseHHMM(str) {
  const [h, m] = str.split(":").map(Number);
  return h * 60 + m;
}

function minsToClock(mins) {
  const wrapped = ((mins % 1440) + 1440) % 1440;
  return format12h(Math.floor(wrapped / 60), wrapped % 60);
}

export function formatDuration(mins) {
  if (mins <= 0) return "now";
  if (mins < 60) return `${Math.round(mins)}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function evaluatePlaceStatus(place, nowDate = new Date()) {
  const ist = getIstParts(nowDate);
  const hours = place.hours || {};

  if (hours.is_24h) {
    return {
      open: true,
      state: "open",
      label: "Open 24h",
      sublabel: "Always accessible",
      closingSoon: false,
      isPeak: isHourInRange(ist.hours, place.peak_hours),
      minsToClose: 1440,
      minsToOpen: 0,
    };
  }

  // Handle weekday-only markets (e.g., Wed Anjuna Flea, Sat Arpora Night Market)
  if (Array.isArray(hours.only_days)) {
    const todayRange = hours.only_days.includes(ist.weekday) ? hours.default : null;
    const prevWeekday = WEEKDAYS[(ist.dayIdx + 6) % 7];
    const prevRange = hours.only_days.includes(prevWeekday) ? hours.default : null;

    if (prevRange) {
      const start = parseHHMM(prevRange[0]);
      const end = parseHHMM(prevRange[1]);
      if (end < start && ist.totalMins < end) {
        const minsLeft = end - ist.totalMins;
        return {
          open: true,
          state: minsLeft <= 60 ? "closing_soon" : "open",
          label: minsLeft <= 60 ? `Closes in ${formatDuration(minsLeft)}` : `Open · till ${minsToClock(end)}`,
          sublabel: `${prevWeekday.toUpperCase()} night session`,
          closingSoon: minsLeft <= 60,
          isPeak: isHourInRange(ist.hours, place.peak_hours),
          minsToClose: minsLeft,
          minsToOpen: 0,
        };
      }
    }

    if (todayRange) {
      const start = parseHHMM(todayRange[0]);
      const end = parseHHMM(todayRange[1]);
      const adjEnd = end <= start ? end + 1440 : end;
      if (ist.totalMins >= start && ist.totalMins < adjEnd) {
        const minsLeft = adjEnd - ist.totalMins;
        return {
          open: true,
          state: minsLeft <= 60 ? "closing_soon" : "open",
          label: minsLeft <= 60 ? `Closes in ${formatDuration(minsLeft)}` : `Open · till ${minsToClock(end)}`,
          sublabel: "Active today",
          closingSoon: minsLeft <= 60,
          isPeak: isHourInRange(ist.hours, place.peak_hours),
          minsToClose: minsLeft,
          minsToOpen: 0,
        };
      }
      if (ist.totalMins < start) {
        return {
          open: false,
          state: "closed",
          label: `Opens ${minsToClock(start)}`,
          sublabel: `In ${formatDuration(start - ist.totalMins)} today`,
          closingSoon: false,
          isPeak: false,
          minsToClose: 0,
          minsToOpen: start - ist.totalMins,
        };
      }
    }

    // Find next matching weekday
    for (let offset = 1; offset <= 7; offset += 1) {
      const dName = WEEKDAYS[(ist.dayIdx + offset) % 7];
      if (hours.only_days.includes(dName)) {
        const label = WEEKDAY_LABELS[(ist.dayIdx + offset) % 7];
        return {
          open: false,
          state: "scheduled",
          label: `Next: ${label}`,
          sublabel: `Opens ${minsToClock(parseHHMM(hours.default[0]))}`,
          closingSoon: false,
          isPeak: false,
          minsToClose: 0,
          minsToOpen: offset * 1440,
        };
      }
    }
  }

  // Regular daily schedule + overnight wrap check from previous day
  const prevWeekday = WEEKDAYS[(ist.dayIdx + 6) % 7];
  const prevRange = (hours.days && hours.days[prevWeekday]) || hours.default;
  if (prevRange) {
    const pStart = parseHHMM(prevRange[0]);
    const pEnd = parseHHMM(prevRange[1]);
    if (pEnd <= pStart && ist.totalMins < pEnd) {
      const minsLeft = pEnd - ist.totalMins;
      return {
        open: true,
        state: minsLeft <= 60 ? "closing_soon" : "open",
        label: minsLeft <= 60 ? `Closes in ${formatDuration(minsLeft)}` : `Open · till ${minsToClock(pEnd)}`,
        sublabel: "Late-night session",
        closingSoon: minsLeft <= 60,
        isPeak: isHourInRange(ist.hours, place.peak_hours),
        minsToClose: minsLeft,
        minsToOpen: 0,
      };
    }
  }

  const todayRange = (hours.days && hours.days[ist.weekday]) || hours.default;
  if (!todayRange) {
    return { open: false, state: "closed", label: "Hours vary", sublabel: "", closingSoon: false, isPeak: false, minsToClose: 0, minsToOpen: 999 };
  }

  const start = parseHHMM(todayRange[0]);
  const end = parseHHMM(todayRange[1]);
  const adjEnd = end <= start ? end + 1440 : end;

  if (ist.totalMins >= start && ist.totalMins < adjEnd) {
    const minsLeft = adjEnd - ist.totalMins;
    const isPeak = isHourInRange(ist.hours, place.peak_hours);
    return {
      open: true,
      state: minsLeft <= 60 ? "closing_soon" : isPeak ? "peak" : "open",
      label: minsLeft <= 60 ? `Closes in ${formatDuration(minsLeft)}` : `Open · till ${minsToClock(end)}`,
      sublabel: isPeak ? "Peak hours now" : "Good time to visit",
      closingSoon: minsLeft <= 60,
      isPeak,
      minsToClose: minsLeft,
      minsToOpen: 0,
    };
  }

  let minsToOpen = start - ist.totalMins;
  let dayWord = "today";
  if (minsToOpen < 0) {
    const nextDay = WEEKDAYS[(ist.dayIdx + 1) % 7];
    const nextRange = (hours.days && hours.days[nextDay]) || hours.default;
    const nextStart = parseHHMM(nextRange[0]);
    minsToOpen = 1440 - ist.totalMins + nextStart;
    dayWord = "tomorrow";
  }

  return {
    open: false,
    state: "closed",
    label: `Opens ${minsToClock((ist.totalMins + minsToOpen) % 1440)}`,
    sublabel: minsToOpen <= 180 ? `In ${formatDuration(minsToOpen)}` : `Next ${dayWord}`,
    closingSoon: false,
    isPeak: false,
    minsToClose: 0,
    minsToOpen,
  };
}

function isHourInRange(hour, range) {
  if (!Array.isArray(range) || range.length !== 2) return false;
  const [a, b] = range;
  if (a <= b) return hour >= a && hour < b;
  return hour >= a || hour < b;
}

export function evaluateEventStatus(evt, nowDate = new Date()) {
  const nowMs = nowDate.getTime();
  const startMs = new Date(evt.start_iso).getTime();
  const endMs = new Date(evt.end_iso).getTime();

  if (nowMs >= startMs && nowMs <= endMs) {
    const leftMins = Math.max(1, Math.round((endMs - nowMs) / 60000));
    return { status: "live", badge: "LIVE NOW", countdown: `Ends in ${formatDuration(leftMins)}` };
  }
  if (nowMs < startMs) {
    const diffMins = Math.round((startMs - nowMs) / 60000);
    if (diffMins < 60 * 18) {
      return { status: "tonight", badge: diffMins < 180 ? "STARTING SOON" : "TODAY", countdown: `Starts in ${formatDuration(diffMins)}` };
    }
    const days = Math.ceil(diffMins / 1440);
    return { status: "upcoming", badge: days === 1 ? "TOMORROW" : `IN ${days} DAYS`, countdown: formatEventDate(evt.start_iso) };
  }
  return { status: "ended", badge: "ENDED", countdown: "Wrapped" };
}

export function formatEventDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function timeAgo(iso, nowDate = new Date()) {
  const diffSec = Math.max(0, Math.floor((nowDate.getTime() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function getHeroGreeting(ist) {
  const h = ist.hours;
  if (h >= 0 && h < 5) {
    return {
      kicker: "After-Hours Pulse · All India",
      headline: "India & Goa after midnight.",
      subtitle: "Live status across all 28 states & 8 UTs—after-hours Vagator rooms, Mumbai skylines, sunrise peaks, and official Instagram handles for every spot.",
    };
  }
  if (h >= 5 && h < 11) {
    return {
      kicker: "Golden Morning · IST",
      headline: "Dawn peaks, brews & calm bays.",
      subtitle: "Sunrise gates from Taj Mahal & Hampi to specialty coffee in Goa, Bengaluru & Shillong—all linked to live Instagram handles.",
    };
  }
  if (h >= 11 && h < 16) {
    return {
      kicker: "Afternoon Radar · IST",
      headline: "Cafes, coastlines & highlands.",
      subtitle: "Explore all 36 Indian states & UTs with live weather, crowd pulses, and verified Instagram guides.",
    };
  }
  if (h >= 16 && h < 19) {
    return {
      kicker: "Golden Hour Live · IST",
      headline: "Chase sunset across India.",
      subtitle: "From Goa cliffs and Rann of Kutch salt flats to Varanasi Ganga Aarti and Radhanagar Beach.",
    };
  }
  return {
    kicker: "Tonight Across India · IST",
    headline: "Where India is glowing tonight.",
    subtitle: "Real-time crowd pulses, Goa NYE lineups, Mumbai & Bengaluru nightlife, and official Instagram handles.",
  };
}

export function getSunCountdown(zone, nowDate = new Date()) {
  if (!zone?.sunrise || !zone?.sunset) return { label: "Sunset", time: "6:09 PM", countdown: "" };
  const ist = getIstParts(nowDate);
  const parseIsoTime = (s) => {
    const part = s.includes("T") ? s.split("T")[1] : s;
    const [h, m] = part.slice(0, 5).split(":").map(Number);
    return h * 60 + m;
  };
  const riseM = parseIsoTime(zone.sunrise);
  const setM = parseIsoTime(zone.sunset);
  if (ist.totalMins < riseM) {
    return { label: "Sunrise", time: minsToClock(riseM), countdown: `in ${formatDuration(riseM - ist.totalMins)}` };
  }
  if (ist.totalMins < setM) {
    return { label: "Sunset", time: minsToClock(setM), countdown: `in ${formatDuration(setM - ist.totalMins)}` };
  }
  const nextRise = 1440 - ist.totalMins + riseM;
  return { label: "Next Sunrise", time: minsToClock(riseM), countdown: `in ${formatDuration(nextRise)}` };
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
