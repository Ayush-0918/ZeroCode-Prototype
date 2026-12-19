(function () {
  "use strict";

  const STORAGE_KEY = "solace_clinic_appointments_v1";
  const STORAGE_VERSION = 1;

  const DOCTORS = Object.freeze([
    {
      id: "dr-meera-nair",
      name: "Dr. Meera Nair",
      specialty: "General Physician",
      portrait: "nair"
    },
    {
      id: "dr-arjun-kapoor",
      name: "Dr. Arjun Kapoor",
      specialty: "Pediatrician",
      portrait: "kapoor"
    },
    {
      id: "dr-priya-deshmukh",
      name: "Dr. Priya Deshmukh",
      specialty: "Dermatologist",
      portrait: "deshmukh"
    },
    {
      id: "dr-rohan-kulkarni",
      name: "Dr. Rohan Kulkarni",
      specialty: "Orthopedic Specialist",
      portrait: "kulkarni"
    }
  ]);

  const SLOTS = Object.freeze([
    { time: "09:00", label: "9:00 AM", period: "morning", minutes: 9 * 60, isLunch: false },
    { time: "09:30", label: "9:30 AM", period: "morning", minutes: 9 * 60 + 30, isLunch: false },
    { time: "10:00", label: "10:00 AM", period: "morning", minutes: 10 * 60, isLunch: false },
    { time: "10:30", label: "10:30 AM", period: "morning", minutes: 10 * 60 + 30, isLunch: false },
    { time: "11:00", label: "11:00 AM", period: "morning", minutes: 11 * 60, isLunch: false },
    { time: "11:30", label: "11:30 AM", period: "morning", minutes: 11 * 60 + 30, isLunch: false },
    { time: "12:00", label: "12:00 PM", period: "morning", minutes: 12 * 60, isLunch: false },
    { time: "12:30", label: "12:30 PM", period: "morning", minutes: 12 * 60 + 30, isLunch: false },
    { time: "13:00", label: "1:00 PM", period: "lunch", minutes: 13 * 60, isLunch: true },
    { time: "13:30", label: "1:30 PM", period: "lunch", minutes: 13 * 60 + 30, isLunch: true },
    { time: "14:00", label: "2:00 PM", period: "afternoon", minutes: 14 * 60, isLunch: false },
    { time: "14:30", label: "2:30 PM", period: "afternoon", minutes: 14 * 60 + 30, isLunch: false },
    { time: "15:00", label: "3:00 PM", period: "afternoon", minutes: 15 * 60, isLunch: false },
    { time: "15:30", label: "3:30 PM", period: "afternoon", minutes: 15 * 60 + 30, isLunch: false },
    { time: "16:00", label: "4:00 PM", period: "afternoon", minutes: 16 * 60, isLunch: false },
    { time: "16:30", label: "4:30 PM", period: "afternoon", minutes: 16 * 60 + 30, isLunch: false }
  ]);

  const SLOT_MAP = new Map(SLOTS.map((s) => [s.time, s]));
  const DOCTOR_MAP = new Map(DOCTORS.map((d) => [d.id, d]));

  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const state = {
    appointments: [],
    selectedDoctorId: DOCTORS[0].id,
    selectedDate: "",
    selectedSlot: null,
    rescheduleId: null,
    confirmCancelId: null,
    highlightedAppointmentId: null,
    dayViewNotice: null,
    storageAvailable: true,
    isSubmitting: false,
    lastTickSignature: "",
    lastRenderedContextKey: "",
    prevDaySlotStates: new Map(),
    displayedToday: 0,
    displayedUpcoming: 0
  };

  const els = {
    liveDateLabel: document.getElementById("live-date-label"),
    liveTimeLabel: document.getElementById("live-time-label"),
    summaryToday: document.getElementById("summary-today-count"),
    summaryUpcoming: document.getElementById("summary-upcoming-count"),
    storageNotice: document.getElementById("storage-notice"),
    schedulerCard: document.getElementById("scheduler-card"),
    modeChip: document.getElementById("mode-chip"),
    bookingHeading: document.getElementById("booking-heading"),
    dateInput: document.getElementById("appointment-date"),
    btnToday: document.getElementById("btn-today"),
    btnNextOpen: document.getElementById("btn-next-open"),
    doctorSelector: document.getElementById("doctor-selector"),
    bookingPanel: document.getElementById("booking-panel"),
    selectedSlotSummary: document.getElementById("selected-slot-summary"),
    bookingForm: document.getElementById("booking-form"),
    nameInput: document.getElementById("patient-name"),
    nameError: document.getElementById("name-error"),
    phoneInput: document.getElementById("patient-phone"),
    phoneError: document.getElementById("phone-error"),
    bookingFeedback: document.getElementById("booking-feedback"),
    bookSubmitBtn: document.getElementById("book-submit-btn"),
    reschedulePanel: document.getElementById("reschedule-panel"),
    reschedulePatientInfo: document.getElementById("reschedule-patient-info"),
    rescheduleTargetSummary: document.getElementById("reschedule-target-summary"),
    rescheduleFeedback: document.getElementById("reschedule-feedback"),
    rescheduleConfirmBtn: document.getElementById("reschedule-confirm-btn"),
    rescheduleKeepBtn: document.getElementById("reschedule-keep-btn"),
    rescheduleCancelBtn: document.getElementById("reschedule-cancel-btn"),
    dayviewHeading: document.getElementById("dayview-heading"),
    dayviewSubtitle: document.getElementById("dayview-subtitle"),
    dayviewPill: document.getElementById("dayview-availability-pill"),
    dayviewAlert: document.getElementById("dayview-alert"),
    dayviewActionBar: document.getElementById("dayview-action-bar"),
    dayviewActionMeta: document.getElementById("dayview-action-meta"),
    dayviewActionBtn: document.getElementById("dayview-action-btn"),
    slotGridContainer: document.getElementById("slot-grid-container"),
    scheduleListHeading: document.getElementById("schedule-list-heading"),
    liveAnnouncer: document.getElementById("live-announcer"),
    appointmentsContainer: document.getElementById("appointments-container")
  };

  let highlightTimer = null;
  let toastTimer = null;
  let countAnimRaf = null;

  /* ---------- Date & Time Helpers (Local Only, No UTC Shift) ---------- */

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getLocalDateStr(dateObj) {
    return (
      dateObj.getFullYear() +
      "-" +
      pad2(dateObj.getMonth() + 1) +
      "-" +
      pad2(dateObj.getDate())
    );
  }

  function getLocalTodayStr(now = new Date()) {
    return getLocalDateStr(now);
  }

  function parseLocalDate(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return null;
    }
    const parts = dateStr.split("-");
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
      return null;
    }
    const d = new Date(year, month - 1, day);
    if (
      d.getFullYear() !== year ||
      d.getMonth() !== month - 1 ||
      d.getDate() !== day
    ) {
      return null;
    }
    return d;
  }

  function isCompletePlausibleDateStr(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return false;
    }
    const year = Number(dateStr.slice(0, 4));
    if (!Number.isInteger(year) || year < 2000) {
      return false;
    }
    return parseLocalDate(dateStr) !== null;
  }

  function isSundayDate(dateStr) {
    const d = parseLocalDate(dateStr);
    return d ? d.getDay() === 0 : false;
  }

  function formatDisplayDate(dateStr) {
    const d = parseLocalDate(dateStr);
    if (!d) return "";
    return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatLiveTime(now = new Date()) {
    const h24 = now.getHours();
    const min = pad2(now.getMinutes());
    const suffix = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${min} ${suffix}`;
  }

  function addDaysToDateStr(dateStr, days) {
    const d = parseLocalDate(dateStr);
    if (!d) return getLocalTodayStr();
    d.setDate(d.getDate() + days);
    return getLocalDateStr(d);
  }

  function findNextOpenDateStr(fromDateStr, now = new Date()) {
    const todayStr = getLocalTodayStr(now);
    const parsedFrom = parseLocalDate(fromDateStr);
    let candidate =
      !parsedFrom || fromDateStr < todayStr
        ? todayStr
        : addDaysToDateStr(fromDateStr, 1);

    for (let i = 0; i < 90; i += 1) {
      if (!isSundayDate(candidate)) {
        const hasAnyOpen = DOCTORS.some((doc) =>
          SLOTS.some(
            (slot) => getSlotStatus(doc.id, candidate, slot, now).state === "available"
          )
        );
        if (hasAnyOpen) {
          return candidate;
        }
      }
      candidate = addDaysToDateStr(candidate, 1);
    }
    return candidate;
  }

  /* ---------- Validation & Normalization ---------- */

  function normalizeName(raw) {
    if (typeof raw !== "string") {
      return { valid: false, value: "", error: "Please enter the patient's full name (2 to 60 characters)." };
    }
    const cleaned = raw.trim().replace(/\s+/g, " ");
    if (!cleaned) {
      return { valid: false, value: "", error: "Please enter the patient's name." };
    }
    if (cleaned.length < 2) {
      return { valid: false, value: cleaned, error: "Name is too short. Enter at least 2 characters." };
    }
    if (cleaned.length > 60) {
      return { valid: false, value: cleaned, error: "Name is too long. Keep it under 60 characters." };
    }
    if (!/^[\p{L}\p{M}\s'.-]+$/u.test(cleaned) || !/\p{L}/u.test(cleaned)) {
      return {
        valid: false,
        value: cleaned,
        error: "Use letters, spaces, apostrophes, hyphens, or dots only."
      };
    }
    return { valid: true, value: cleaned, error: "" };
  }

  function normalizePhone(raw) {
    if (typeof raw !== "string") {
      return { valid: false, value: "", error: "Please enter a 10-digit phone number." };
    }
    const stripped = raw.trim().replace(/[\s\-().]/g, "");
    if (!stripped) {
      return { valid: false, value: "", error: "Please enter the patient's 10-digit phone number." };
    }

    let digits = stripped;
    if (digits.startsWith("+91")) {
      digits = digits.slice(3);
    } else if (digits.startsWith("+")) {
      return {
        valid: false,
        value: "",
        error: "Use a 10-digit local number or +91 prefix."
      };
    }

    if (!/^\d+$/.test(digits)) {
      return {
        valid: false,
        value: "",
        error: "Remove any letters or extra symbols and enter 10 digits."
      };
    }

    if (digits.length === 12 && digits.startsWith("91")) {
      digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }

    if (digits.length !== 10) {
      return {
        valid: false,
        value: "",
        error: "Enter exactly 10 digits (for example 98765 43210 or +91 98765-43210)."
      };
    }

    return { valid: true, value: digits, error: "" };
  }

  function formatPhoneDisplay(digits) {
    if (typeof digits !== "string" || digits.length !== 10) {
      return "";
    }
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }

  function getFirstName(fullName) {
    if (typeof fullName !== "string" || !fullName.trim()) return "";
    return fullName.trim().split(" ")[0];
  }

  /* ---------- Persistence & Sanitization ---------- */

  function sanitizeStoredRecord(record, acceptedList) {
    if (!record || typeof record !== "object") return null;
    if (typeof record.id !== "string" || !record.id.trim()) return null;
    if (typeof record.doctorId !== "string" || !DOCTOR_MAP.has(record.doctorId)) return null;

    const parsedDate = parseLocalDate(record.date);
    if (!parsedDate || isSundayDate(record.date)) return null;

    const slotObj = typeof record.slot === "string" ? SLOT_MAP.get(record.slot) : null;
    if (!slotObj || slotObj.isLunch) return null;

    const nameRes = normalizeName(record.name);
    if (!nameRes.valid) return null;

    const phoneRes = normalizePhone(record.phone);
    if (!phoneRes.valid) return null;

    const duplicateId = acceptedList.some((a) => a.id === record.id);
    if (duplicateId) return null;

    const doctorConflict = acceptedList.some(
      (a) => a.doctorId === record.doctorId && a.date === record.date && a.slot === record.slot
    );
    if (doctorConflict) return null;

    const patientConflict = acceptedList.some(
      (a) => a.phone === phoneRes.value && a.date === record.date && a.slot === record.slot
    );
    if (patientConflict) return null;

    const createdAt =
      typeof record.createdAt === "number" && Number.isFinite(record.createdAt)
        ? record.createdAt
        : Date.now();

    return {
      id: record.id.trim(),
      doctorId: record.doctorId,
      date: record.date,
      slot: record.slot,
      name: nameRes.value,
      phone: phoneRes.value,
      createdAt
    };
  }

  function loadAppointmentsFromStorage() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (_storageErr) {
      return { appointments: [], storageAvailable: false };
    }

    if (raw === null) {
      return { appointments: [], storageAvailable: true };
    }

    try {
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        parsed.version !== STORAGE_VERSION ||
        !Array.isArray(parsed.appointments)
      ) {
        return { appointments: [], storageAvailable: true };
      }

      const valid = [];
      for (const item of parsed.appointments) {
        const clean = sanitizeStoredRecord(item, valid);
        if (clean) valid.push(clean);
      }
      return { appointments: valid, storageAvailable: true };
    } catch (_parseErr) {
      return { appointments: [], storageAvailable: true };
    }
  }

  function saveAppointmentsToStorage(appointments) {
    try {
      const payload = JSON.stringify({
        version: STORAGE_VERSION,
        appointments
      });
      window.localStorage.setItem(STORAGE_KEY, payload);
      state.storageAvailable = true;
      return true;
    } catch (_err) {
      state.storageAvailable = false;
      return false;
    }
  }

  function createAppointmentId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `apt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  /* ---------- Core Scheduling & Conflict Logic ---------- */

  function getSlotStatus(doctorId, dateStr, slotObj, now = new Date()) {
    if (slotObj.isLunch) {
      return { state: "lunch", appointment: null };
    }

    const parsed = parseLocalDate(dateStr);
    const todayStr = getLocalTodayStr(now);

    if (!parsed || dateStr < todayStr || isSundayDate(dateStr)) {
      return { state: "unavailable", appointment: null };
    }

    const existing = state.appointments.find(
      (a) => a.doctorId === doctorId && a.date === dateStr && a.slot === slotObj.time
    );
    if (existing) {
      return { state: "booked", appointment: existing };
    }

    if (dateStr === todayStr) {
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      if (nowMinutes >= slotObj.minutes) {
        return { state: "past", appointment: null };
      }
    }

    return { state: "available", appointment: null };
  }

  function validateBookingCandidate({ doctorId, date, slot, phone, excludeId = null, now = new Date() }) {
    if (!DOCTOR_MAP.has(doctorId)) {
      return { ok: false, message: "Please select a doctor." };
    }

    const parsedDate = parseLocalDate(date);
    if (!parsedDate) {
      return { ok: false, message: "Please choose a valid appointment date." };
    }

    const todayStr = getLocalTodayStr(now);
    if (date < todayStr) {
      return { ok: false, message: "Past dates cannot be booked. Choose today or a future working day." };
    }

    if (isSundayDate(date)) {
      return { ok: false, message: "The clinic is closed on Sundays. Please choose Monday through Saturday." };
    }

    const slotObj = SLOT_MAP.get(slot);
    if (!slotObj || slotObj.isLunch) {
      return { ok: false, message: "Please choose an open 30-minute time slot outside lunch break." };
    }

    if (date === todayStr) {
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      if (nowMinutes >= slotObj.minutes) {
        return {
          ok: false,
          staleSlot: true,
          message: `${slotObj.label} has already started or passed today. Please choose a later time.`
        };
      }
    }

    const doctorConflict = state.appointments.find(
      (a) =>
        a.id !== excludeId &&
        a.doctorId === doctorId &&
        a.date === date &&
        a.slot === slot
    );
    if (doctorConflict) {
      const doc = DOCTOR_MAP.get(doctorId);
      return {
        ok: false,
        staleSlot: true,
        message: `${doc.name} is already booked at ${slotObj.label} on ${formatDisplayDate(date)}. Choose another time.`
      };
    }

    const patientConflict = state.appointments.find(
      (a) =>
        a.id !== excludeId &&
        a.phone === phone &&
        a.date === date &&
        a.slot === slot
    );
    if (patientConflict) {
      const otherDoc = DOCTOR_MAP.get(patientConflict.doctorId);
      return {
        ok: false,
        message: `Patient (${formatPhoneDisplay(phone)}) already has an appointment with ${otherDoc ? otherDoc.name : "another doctor"} on ${formatDisplayDate(date)} at ${slotObj.label}.`
      };
    }

    return { ok: true, message: "" };
  }

  function sortAppointmentsChronologically(list) {
    return [...list].sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.slot !== b.slot) return a.slot < b.slot ? -1 : 1;
      return a.createdAt - b.createdAt;
    });
  }

  function countDoctorAvailableSlots(doctorId, dateStr, now = new Date()) {
    const parsed = parseLocalDate(dateStr);
    const todayStr = getLocalTodayStr(now);
    if (!parsed || dateStr < todayStr || isSundayDate(dateStr)) {
      return 0;
    }
    let open = 0;
    for (const slot of SLOTS) {
      if (getSlotStatus(doctorId, dateStr, slot, now).state === "available") {
        open += 1;
      }
    }
    return open;
  }

  /* ---------- Focus Preservation & Safe Post-Action Focus ---------- */

  function isTouchEnvironment() {
    return Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function captureFocusAnchor() {
    const active = document.activeElement;
    if (!active || active === document.body) return null;

    if (
      active === els.nameInput ||
      active === els.phoneInput ||
      active === els.dateInput
    ) {
      return null;
    }

    const docBtn = active.closest && active.closest("#doctor-selector [data-doctor-id]");
    if (docBtn) {
      return { zone: "doctor", doctorId: docBtn.getAttribute("data-doctor-id") };
    }

    const slotBtn = active.closest && active.closest("#slot-grid-container button[data-slot]");
    if (slotBtn) {
      return { zone: "slot", slotTime: slotBtn.getAttribute("data-slot") };
    }

    const aptBtn = active.closest && active.closest("#appointments-container button[data-apt-action]");
    if (aptBtn) {
      return {
        zone: "apt-btn",
        action: aptBtn.getAttribute("data-apt-action"),
        aptId: aptBtn.getAttribute("data-apt-id")
      };
    }

    if (active.closest && active.closest("#earlier-details > summary")) {
      return { zone: "earlier-summary" };
    }

    if (active === els.dayviewActionBtn) {
      return { zone: "dayview-action-btn" };
    }

    return null;
  }

  function restoreFocusAnchor(anchor) {
    if (!anchor) return;
    const active = document.activeElement;
    if (
      active === els.nameInput ||
      active === els.phoneInput ||
      active === els.dateInput
    ) {
      return;
    }

    let target = null;
    if (anchor.zone === "doctor") {
      target = els.doctorSelector.querySelector(
        `[data-doctor-id="${CSS.escape(anchor.doctorId)}"]`
      );
    } else if (anchor.zone === "slot") {
      target = els.slotGridContainer.querySelector(
        `button[data-slot="${CSS.escape(anchor.slotTime)}"]`
      );
    } else if (anchor.zone === "apt-btn") {
      target = els.appointmentsContainer.querySelector(
        `button[data-apt-action="${CSS.escape(anchor.action)}"][data-apt-id="${CSS.escape(anchor.aptId)}"]`
      );
    } else if (anchor.zone === "earlier-summary") {
      target = document.querySelector("#earlier-details > summary");
    } else if (anchor.zone === "dayview-action-btn") {
      target = !els.dayviewActionBar.hidden ? els.dayviewActionBtn : null;
    }

    if (target && !target.disabled && typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
  }

  function focusSelectedDoctorChip() {
    const chip = els.doctorSelector.querySelector(
      `[data-doctor-id="${CSS.escape(state.selectedDoctorId)}"]`
    );
    if (chip && typeof chip.focus === "function") {
      chip.focus({ preventScroll: true });
    }
  }

  function focusSlotTileOrDoctorChip(slotTime) {
    if (slotTime) {
      const tile = els.slotGridContainer.querySelector(
        `button[data-slot="${CSS.escape(slotTime)}"]`
      );
      if (tile && !tile.disabled && typeof tile.focus === "function") {
        tile.focus({ preventScroll: true });
        return;
      }
    }
    focusSelectedDoctorChip();
  }

  /* ---------- Original Flat-Clay Vector Artwork (Inline SVG) ---------- */

  function getDoctorPortraitSvg(portraitKey) {
    switch (portraitKey) {
      case "nair":
        return `
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none" aria-hidden="true">
            <rect width="44" height="44" rx="22" fill="#e6f2ef" />
            <path d="M12.5 23.5c0-6.8 4-11.5 9.5-11.5s9.5 4.7 9.5 11.5v4.5h-19v-4.5Z" fill="#2e2932" />
            <path d="M8.5 44c1.2-7.5 6.4-11.5 13.5-11.5S34.3 36.5 35.5 44H8.5Z" fill="#518983" />
            <path d="M16 32.8l6 5.2 6-5.2" fill="#f7f4ee" />
            <rect x="19" y="27.5" width="6" height="6" rx="3" fill="#c98e6b" />
            <circle cx="22" cy="21" r="7.2" fill="#d79e7c" />
            <path d="M15 20.5c1-4 4.2-6 7.4-6 3.5 0 6.2 2.2 6.6 5.6-1.8-1.5-4.3-2.2-7-2.2-2.8 0-5.1.8-7 2.6Z" fill="#2e2932" />
            <circle cx="19.5" cy="21.4" r="0.8" fill="#252227" />
            <circle cx="24.5" cy="21.4" r="0.8" fill="#252227" />
            <path d="M20.3 24.4c1.1.8 2.3.8 3.4 0" stroke="#996148" stroke-width="1.2" stroke-linecap="round" />
            <path d="M15.8 33.4v4.6a3.5 3.5 0 0 0 3.5 3.5h.5" stroke="#eef5f4" stroke-width="1.6" stroke-linecap="round" />
            <path d="M28.2 33.4v4.6a3.5 3.5 0 0 1-3.5 3.5h-.5" stroke="#eef5f4" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="22" cy="41.5" r="2" fill="#dbe9e7" stroke="#2c5f62" stroke-width="1.2" />
          </svg>
        `;
      case "kapoor":
        return `
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none" aria-hidden="true">
            <rect width="44" height="44" rx="22" fill="#e8eff8" />
            <path d="M8.5 44c1.2-7.5 6.4-11.5 13.5-11.5S34.3 36.5 35.5 44H8.5Z" fill="#5b7ea4" />
            <path d="M17.2 32.6l4.8 4.4 4.8-4.4" fill="#edf2f7" />
            <rect x="19" y="27.5" width="6" height="6" rx="3" fill="#cf9873" />
            <circle cx="22" cy="21" r="7.2" fill="#deaa85" />
            <path d="M14.7 19.8c.2-4.8 3.4-7.8 7.6-7.8 4.3 0 7.1 2.9 7.1 7.6-.9-1.7-2.8-2.8-5.3-3-2.9-.2-6.5.5-9.4 3.2Z" fill="#2c3138" />
            <circle cx="19.5" cy="21.4" r="0.8" fill="#252227" />
            <circle cx="24.5" cy="21.4" r="0.8" fill="#252227" />
            <path d="M20 24.3c1.2.9 2.8.9 4 0" stroke="#9d684a" stroke-width="1.2" stroke-linecap="round" />
            <path d="M16 33.6v4.4a3.2 3.2 0 0 0 3.2 3.2h.8" stroke="#f5f8fc" stroke-width="1.6" stroke-linecap="round" />
            <path d="M28 33.6v4.4a3.2 3.2 0 0 1-3.2 3.2H24" stroke="#f5f8fc" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="22" cy="41.2" r="2" fill="#f3c5b8" stroke="#456589" stroke-width="1.2" />
          </svg>
        `;
      case "deshmukh":
        return `
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none" aria-hidden="true">
            <rect width="44" height="44" rx="22" fill="#f2edf6" />
            <circle cx="22" cy="10.8" r="4.3" fill="#2b2630" />
            <path d="M8.5 44c1.2-7.5 6.4-11.5 13.5-11.5S34.3 36.5 35.5 44H8.5Z" fill="#f4f2ef" stroke="#dad5ce" stroke-width="0.8" />
            <path d="M16.5 32.8l5.5 5 5.5-5" fill="#7c6885" />
            <rect x="19" y="27.5" width="6" height="6" rx="3" fill="#cfa07e" />
            <circle cx="22" cy="21" r="7.2" fill="#dfb08e" />
            <path d="M14.8 20c.3-4.3 3.3-6.8 7.2-6.8s6.9 2.5 7.2 6.8c-1.8-1.8-4.5-2.6-7.2-2.6s-5.4.8-7.2 2.6Z" fill="#2b2630" />
            <circle cx="19.5" cy="21.4" r="0.8" fill="#252227" />
            <circle cx="24.5" cy="21.4" r="0.8" fill="#252227" />
            <path d="M20.3 24.4c1.1.7 2.3.7 3.4 0" stroke="#a36c4f" stroke-width="1.2" stroke-linecap="round" />
            <path d="M16.2 33.4v4.4a3.2 3.2 0 0 0 3.2 3.2h.7" stroke="#5b5463" stroke-width="1.5" stroke-linecap="round" />
            <path d="M27.8 33.4v4.4a3.2 3.2 0 0 1-3.2 3.2h-.7" stroke="#5b5463" stroke-width="1.5" stroke-linecap="round" />
            <circle cx="22" cy="41" r="1.9" fill="#d9d1e0" stroke="#5b5463" stroke-width="1.1" />
          </svg>
        `;
      case "kulkarni":
      default:
        return `
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none" aria-hidden="true">
            <rect width="44" height="44" rx="22" fill="#ebf1f0" />
            <path d="M8.5 44c1.2-7.5 6.4-11.5 13.5-11.5S34.3 36.5 35.5 44H8.5Z" fill="#3a4f5c" />
            <path d="M17 32.8l5 5 5-5" fill="#cce3de" />
            <rect x="19" y="27.5" width="6" height="6" rx="3" fill="#ad7757" />
            <circle cx="22" cy="21" r="7.2" fill="#ba8261" />
            <path d="M15 21.6a7 7 0 0 0 14 0v1.3a6.9 6.9 0 0 1-14 0v-1.3Z" fill="#2c2422" opacity="0.22" />
            <path d="M14.8 19.6c.4-4.7 3.4-7.6 7.4-7.6 4.1 0 6.9 2.7 7 7.2-1.4-1.7-3.8-2.4-6.8-2.3-2.9.1-5.4.9-7.6 2.7Z" fill="#262224" />
            <circle cx="19.5" cy="21.2" r="0.8" fill="#1e1b1d" />
            <circle cx="24.5" cy="21.2" r="0.8" fill="#1e1b1d" />
            <path d="M20.3 24.4c1.1.7 2.3.7 3.4 0" stroke="#754731" stroke-width="1.2" stroke-linecap="round" />
            <path d="M16 33.4v4.6a3.3 3.3 0 0 0 3.3 3.3h.7" stroke="#edf3f2" stroke-width="1.6" stroke-linecap="round" />
            <path d="M28 33.4v4.6a3.3 3.3 0 0 1-3.3 3.3H24" stroke="#edf3f2" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="22" cy="41.3" r="2" fill="#cce3de" stroke="#2c3e48" stroke-width="1.2" />
          </svg>
        `;
    }
  }

  function getSlotIconSvg(slotState) {
    switch (slotState) {
      case "selected":
      case "available":
        return `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 5"/></svg>`;
      case "booked":
        return `<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true"><circle cx="8" cy="5.2" r="2.4"/><path d="M3.5 13.3c.7-2.4 2.4-3.6 4.5-3.6s3.8 1.2 4.5 3.6H3.5Z"/></svg>`;
      case "lunch":
        return `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5h7v3.2a3.2 3.2 0 0 1-3.2 3.2H6.7a3.2 3.2 0 0 1-3.2-3.2V6.5Z"/><path d="M10.5 7.5h1.3a1.5 1.5 0 0 1 0 3h-1.3"/></svg>`;
      case "past":
        return `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.4"/></svg>`;
      case "unavailable":
      default:
        return `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M4.2 11.8L11.8 4.2"/></svg>`;
    }
  }

  function getClosedClinicSvg(isSunday) {
    return `
      <svg class="dayview-empty-art" viewBox="0 0 140 96" width="140" height="96" fill="none" aria-hidden="true">
        <ellipse cx="70" cy="86" rx="50" ry="6" fill="#e5eceb" />
        <rect x="28" y="24" width="84" height="58" rx="14" fill="#ffffff" stroke="#cbd8d7" stroke-width="1.8" />
        <path d="M28 38h84" stroke="#e2ebea" stroke-width="1.6" />
        <rect x="44" y="16" width="8" height="14" rx="4" fill="#7aa6a1" />
        <rect x="88" y="16" width="8" height="14" rx="4" fill="#7aa6a1" />
        <circle cx="70" cy="58" r="15" fill="${isSunday ? "#fdf6e9" : "#eef3f3"}" stroke="${isSunday ? "#e3c588" : "#c5d1d1"}" stroke-width="1.6" />
        ${isSunday
        ? `<path d="M74 52a7.2 7.2 0 1 0 3.5 11.5A6 6 0 0 1 74 52Z" fill="#d9a14a" />`
        : `<path d="M70 51v7.5l4.5 2.6" stroke="#4a5a5c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />`
      }
      </svg>
    `;
  }

  function getEmptyLedgerSvg() {
    return `
      <svg viewBox="0 0 110 74" width="110" height="74" fill="none" aria-hidden="true">
        <ellipse cx="55" cy="67" rx="38" ry="5" fill="#e5eceb" />
        <rect x="27" y="12" width="56" height="50" rx="12" fill="#ffffff" stroke="#cddad9" stroke-width="1.6" />
        <rect x="41" y="7" width="28" height="10" rx="5" fill="#9bc5bf" />
        <path d="M39 30h32M39 40h24M39 50h16" stroke="#d9e4e3" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="77" cy="49" r="10" fill="#e5f3f1" stroke="#aad6cf" stroke-width="1.4" />
        <path d="M73.5 49.2l2.3 2.3 4.7-4.7" stroke="#186a65" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    `;
  }

  function getSuccessMomentSvg() {
    return `
      <svg viewBox="0 0 22 22" width="20" height="20" fill="none" aria-hidden="true">
        <circle cx="11" cy="11" r="10" fill="#6ee7b7" />
        <path d="M6.8 11.3L9.7 14.2L15.4 8.2" stroke="#102b2e" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    `;
  }

  /* ---------- UI Rendering ---------- */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function animateSummaryCounters(targetToday, targetUpcoming) {
    const safeToday = Number.isFinite(targetToday) ? targetToday : 0;
    const safeUpcoming = Number.isFinite(targetUpcoming) ? targetUpcoming : 0;

    if (
      document.hidden ||
      prefersReducedMotion() ||
      (state.displayedToday === safeToday && state.displayedUpcoming === safeUpcoming)
    ) {
      state.displayedToday = safeToday;
      state.displayedUpcoming = safeUpcoming;
      els.summaryToday.textContent = String(safeToday);
      els.summaryUpcoming.textContent = String(safeUpcoming);
      return;
    }

    if (countAnimRaf) {
      window.cancelAnimationFrame(countAnimRaf);
    }

    const startToday = state.displayedToday;
    const startUpcoming = state.displayedUpcoming;
    const startTime = performance.now();
    const duration = 300;

    const step = (nowTs) => {
      const progress = Math.min(1, (nowTs - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const curToday = Math.round(startToday + (safeToday - startToday) * eased);
      const curUpcoming = Math.round(startUpcoming + (safeUpcoming - startUpcoming) * eased);
      els.summaryToday.textContent = String(curToday);
      els.summaryUpcoming.textContent = String(curUpcoming);
      if (progress < 1) {
        countAnimRaf = window.requestAnimationFrame(step);
      } else {
        state.displayedToday = safeToday;
        state.displayedUpcoming = safeUpcoming;
        countAnimRaf = null;
      }
    };

    countAnimRaf = window.requestAnimationFrame(step);
  }

  function renderClockAndSummary(now = new Date()) {
    const todayStr = getLocalTodayStr(now);
    els.liveDateLabel.textContent = formatDisplayDate(todayStr);
    els.liveTimeLabel.textContent = formatLiveTime(now);
    els.dateInput.min = todayStr;

    let todayCount = 0;
    let upcomingCount = 0;
    for (const apt of state.appointments) {
      if (apt.date === todayStr) {
        todayCount += 1;
      } else if (apt.date > todayStr) {
        upcomingCount += 1;
      }
    }

    animateSummaryCounters(todayCount, upcomingCount);
    els.storageNotice.hidden = state.storageAvailable;
  }

  function renderDoctors(now = new Date()) {
    const html = DOCTORS.map((doc) => {
      const selected = doc.id === state.selectedDoctorId;
      const openCount = countDoctorAvailableSlots(doc.id, state.selectedDate, now);
      const countText =
        !parseLocalDate(state.selectedDate) ||
          state.selectedDate < getLocalTodayStr(now) ||
          isSundayDate(state.selectedDate)
          ? "Closed"
          : `${openCount} open`;

      return `
        <button
          type="button"
          class="doctor-card ${selected ? "is-selected" : ""}"
          role="radio"
          aria-checked="${selected ? "true" : "false"}"
          tabindex="${selected ? "0" : "-1"}"
          data-doctor-id="${doc.id}"
        >
          <span class="doctor-avatar">${getDoctorPortraitSvg(doc.portrait)}</span>
          <span class="doctor-info">
            <span class="doctor-name">${escapeHtml(doc.name)}</span>
            <span class="doctor-specialty">${escapeHtml(doc.specialty)}</span>
          </span>
          <span class="doctor-meta tabular">${escapeHtml(countText)}</span>
        </button>
      `;
    }).join("");

    els.doctorSelector.innerHTML = html;
  }

  function renderDayView(now = new Date()) {
    const doc = DOCTOR_MAP.get(state.selectedDoctorId);
    const dateStr = state.selectedDate;
    const parsedDate = parseLocalDate(dateStr);
    const todayStr = getLocalTodayStr(now);

    els.dayviewSubtitle.textContent = parsedDate
      ? `${doc.name} (${doc.specialty}) · ${formatDisplayDate(dateStr)}`
      : `${doc.name} (${doc.specialty}) · Select a valid date`;

    const isInvalidDate = !parsedDate;
    const isPastDate = parsedDate && dateStr < todayStr;
    const isSunday = parsedDate && isSundayDate(dateStr);

    let availableCount = 0;
    let bookedCount = 0;

    if (!isInvalidDate && !isPastDate && !isSunday) {
      for (const slot of SLOTS) {
        if (slot.isLunch) continue;
        const status = getSlotStatus(doc.id, dateStr, slot, now);
        if (status.state === "available") availableCount += 1;
        if (status.state === "booked") bookedCount += 1;
      }
    }

    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const allTodaySlotsPassed =
      !isInvalidDate &&
      !isPastDate &&
      !isSunday &&
      dateStr === todayStr &&
      SLOTS.every((s) => s.isLunch || nowMinutes >= s.minutes);

    if (isInvalidDate) {
      els.dayviewPill.textContent = "Invalid date";
      els.dayviewPill.className = "availability-pill availability-pill--closed";
    } else if (isPastDate) {
      els.dayviewPill.textContent = "Past date · Unavailable";
      els.dayviewPill.className = "availability-pill availability-pill--closed";
    } else if (isSunday) {
      els.dayviewPill.textContent = "Sunday · Closed";
      els.dayviewPill.className = "availability-pill availability-pill--closed";
    } else {
      els.dayviewPill.textContent = `${availableCount} available · ${bookedCount} booked`;
      els.dayviewPill.className = "availability-pill tabular";
    }

    if (isInvalidDate) {
      els.dayviewAlert.hidden = false;
      els.dayviewAlert.className = "dayview-alert";
      els.dayviewAlert.textContent = "Please choose a valid calendar date.";
    } else if (isPastDate) {
      els.dayviewAlert.hidden = false;
      els.dayviewAlert.className = "dayview-alert";
      els.dayviewAlert.textContent = "This date has already passed. Choose today or a future working day.";
    } else if (isSunday) {
      els.dayviewAlert.hidden = false;
      els.dayviewAlert.className = "dayview-alert";
      els.dayviewAlert.textContent = "The clinic is closed on Sundays. Please choose Monday through Saturday.";
    } else if (state.dayViewNotice) {
      els.dayviewAlert.hidden = false;
      els.dayviewAlert.className =
        state.dayViewNotice.type === "info" ? "dayview-alert dayview-alert--info" : "dayview-alert";
      els.dayviewAlert.textContent = state.dayViewNotice.text;
    } else if (allTodaySlotsPassed) {
      els.dayviewAlert.hidden = false;
      els.dayviewAlert.className = "dayview-alert dayview-alert--info";
      els.dayviewAlert.textContent =
        "No slots remain for today — every appointment time has passed. Choose Next Open Day above to view the next working day.";
    } else {
      els.dayviewAlert.hidden = true;
      els.dayviewAlert.textContent = "";
    }

    const contextKey = `${doc.id}::${dateStr}`;
    const shouldStagger = state.lastRenderedContextKey !== contextKey;

    if (isInvalidDate || isPastDate || isSunday) {
      state.lastRenderedContextKey = contextKey;
      state.prevDaySlotStates = new Map();
      const emptyTitle = isSunday
        ? "Clinic is closed on Sundays"
        : isPastDate
          ? "This date has already passed"
          : "Choose a valid date";
      const emptyCopy = isSunday
        ? "All 14 consultation slots are unavailable on Sundays. Select Monday through Saturday or use Next Open Day."
        : isPastDate
          ? "Appointments cannot be booked on earlier dates. Pick today or a future working day to view open slots."
          : "Enter a valid calendar date to view the doctor's schedule.";

      els.slotGridContainer.innerHTML = `
        <div class="dayview-empty-state" role="status">
          ${getClosedClinicSvg(Boolean(isSunday))}
          <span class="dayview-empty-badge">
            ${getSlotIconSvg("unavailable")}
            <span>Unavailable</span>
          </span>
          <h3 class="dayview-empty-title">${emptyTitle}</h3>
          <p class="dayview-empty-copy">${emptyCopy}</p>
        </div>
      `;
      return;
    }

    const showLiveMarker = dateStr === todayStr && nowMinutes >= 9 * 60 && nowMinutes < 17 * 60;
    let markerInserted = false;

    const groups = [
      { title: "Morning · 9:00 AM – 1:00 PM", period: "morning", gridClass: "slot-grid" },
      { title: "Midday · 1:00 PM – 2:00 PM", period: "lunch", gridClass: "slot-grid slot-grid--lunch" },
      { title: "Afternoon · 2:00 PM – 5:00 PM", period: "afternoon", gridClass: "slot-grid" }
    ];

    const nextSlotStates = new Map();
    let tileOrder = 0;

    const sectionsHtml = groups
      .map((group) => {
        const groupSlots = SLOTS.filter((s) => s.period === group.period);
        const itemsHtml = [];

        for (const slot of groupSlots) {
          if (showLiveMarker && !markerInserted && nowMinutes < slot.minutes) {
            markerInserted = true;
            itemsHtml.push(`
              <div class="live-time-marker" aria-hidden="true">
                <span class="live-time-marker-pill">
                  <span class="live-time-marker-dot"></span>
                  <span>Now · ${escapeHtml(formatLiveTime(now))}</span>
                </span>
              </div>
            `);
          }

          const status = getSlotStatus(doc.id, dateStr, slot, now);
          nextSlotStates.set(slot.time, status.state);

          const prevState = !shouldStagger ? state.prevDaySlotStates.get(slot.time) : null;
          const justBooked = prevState === "available" && status.state === "booked";
          const justReleased = prevState === "booked" && status.state === "available";

          const animClasses = [
            shouldStagger ? "is-stagger-enter" : "",
            justBooked ? "is-just-booked" : "",
            justReleased ? "is-just-released" : ""
          ]
            .filter(Boolean)
            .join(" ");

          const staggerStyle = shouldStagger ? `style="--stagger-index: ${tileOrder}"` : "";
          tileOrder += 1;

          const isSelected = status.state === "available" && state.selectedSlot === slot.time;
          const visualState = isSelected ? "selected" : status.state;

          if (status.state === "lunch") {
            itemsHtml.push(`
              <button
                type="button"
                class="slot-btn slot-btn--lunch ${animClasses}"
                ${staggerStyle}
                disabled
                aria-label="${slot.label}, Lunch break, not bookable"
              >
                <span class="slot-top">
                  <span class="slot-time">${slot.label}</span>
                  <span class="slot-icon">${getSlotIconSvg("lunch")}</span>
                </span>
                <span class="slot-status">Lunch break</span>
              </button>
            `);
            continue;
          }

          if (status.state === "past") {
            itemsHtml.push(`
              <button
                type="button"
                class="slot-btn slot-btn--past ${animClasses}"
                ${staggerStyle}
                disabled
                aria-label="${slot.label}, Past"
              >
                <span class="slot-top">
                  <span class="slot-time">${slot.label}</span>
                  <span class="slot-icon">${getSlotIconSvg("past")}</span>
                </span>
                <span class="slot-status">Past</span>
              </button>
            `);
            continue;
          }

          if (status.state === "booked" && status.appointment) {
            const apt = status.appointment;
            const firstName = getFirstName(apt.name);
            const isRescheduleOrigin = state.rescheduleId === apt.id;
            const labelSuffix = isRescheduleOrigin ? "Current slot" : `Booked · ${firstName}`;
            itemsHtml.push(`
              <button
                type="button"
                class="slot-btn slot-btn--booked ${isRescheduleOrigin ? "slot-btn--booked-current" : ""} ${animClasses}"
                ${staggerStyle}
                data-slot="${slot.time}"
                data-slot-action="view-booked"
                data-appointment-id="${escapeHtml(apt.id)}"
                aria-label="${slot.label}, Booked for ${escapeHtml(apt.name)}. Activate to locate appointment in list."
              >
                <span class="slot-top">
                  <span class="slot-time">${slot.label}</span>
                  <span class="slot-icon">${getSlotIconSvg("booked")}</span>
                </span>
                <span class="slot-status">${escapeHtml(labelSuffix)}</span>
              </button>
            `);
            continue;
          }

          itemsHtml.push(`
            <button
              type="button"
              class="slot-btn ${isSelected ? "slot-btn--selected" : "slot-btn--available"} ${animClasses}"
              ${staggerStyle}
              data-slot="${slot.time}"
              data-slot-action="select-available"
              aria-pressed="${isSelected ? "true" : "false"}"
              aria-label="${slot.label}, ${isSelected ? "Selected" : "Available"}"
            >
              <span class="slot-top">
                <span class="slot-time">${slot.label}</span>
                <span class="slot-icon">${getSlotIconSvg(visualState)}</span>
              </span>
              <span class="slot-status">${isSelected ? "Selected" : "Available"}</span>
            </button>
          `);
        }

        if (showLiveMarker && !markerInserted && group.period === "afternoon") {
          markerInserted = true;
          itemsHtml.push(`
            <div class="live-time-marker" aria-hidden="true">
              <span class="live-time-marker-pill">
                <span class="live-time-marker-dot"></span>
                <span>Now · ${escapeHtml(formatLiveTime(now))}</span>
              </span>
            </div>
          `);
        }

        return `
          <div class="slot-group">
            <h3 class="slot-group-title">${group.title}</h3>
            <div class="${group.gridClass}">
              ${itemsHtml.join("")}
            </div>
          </div>
        `;
      })
      .join("");

    state.lastRenderedContextKey = contextKey;
    state.prevDaySlotStates = nextSlotStates;
    els.slotGridContainer.innerHTML = sectionsHtml;
  }

  function renderActionPanels() {
    const doc = DOCTOR_MAP.get(state.selectedDoctorId);
    const slotObj = state.selectedSlot ? SLOT_MAP.get(state.selectedSlot) : null;
    const dateLabel = formatDisplayDate(state.selectedDate);

    if (slotObj && dateLabel) {
      els.dayviewActionBar.hidden = false;
      els.dayviewActionMeta.textContent = `${doc.name} · ${dateLabel} at ${slotObj.label}`;
      els.dayviewActionBtn.textContent = state.rescheduleId ? "Confirm Reschedule" : "Book Appointment";
      document.body.classList.add("has-dayview-action-bar");
    } else {
      els.dayviewActionBar.hidden = true;
      els.dayviewActionMeta.textContent = "";
      document.body.classList.remove("has-dayview-action-bar");
    }

    if (state.rescheduleId) {
      const targetApt = state.appointments.find((a) => a.id === state.rescheduleId);
      if (!targetApt) {
        state.rescheduleId = null;
      } else {
        els.schedulerCard.classList.add("is-reschedule-mode");
        els.modeChip.className = "glass-chip glass-chip--amber";
        els.modeChip.textContent = "Rescheduling";
        els.bookingHeading.textContent = "Choose a new doctor & date";
        els.bookingPanel.hidden = true;
        els.reschedulePanel.hidden = false;

        const origDoc = DOCTOR_MAP.get(targetApt.doctorId);
        const origSlot = SLOT_MAP.get(targetApt.slot);

        els.reschedulePatientInfo.innerHTML = `
          <div class="reschedule-patient-name">${escapeHtml(targetApt.name)} · <span class="tabular">${escapeHtml(formatPhoneDisplay(targetApt.phone))}</span></div>
          <div class="reschedule-current-meta">
            Current: ${escapeHtml(origDoc ? origDoc.name : "")} · ${escapeHtml(formatDisplayDate(targetApt.date))} at ${escapeHtml(origSlot ? origSlot.label : targetApt.slot)}
          </div>
        `;

        if (slotObj && dateLabel) {
          els.rescheduleTargetSummary.className = "slot-summary-box slot-summary-box--ready";
          els.rescheduleTargetSummary.innerHTML = `
            <span class="slot-summary-label">New Selected Slot</span>
            <span class="slot-summary-main">${escapeHtml(doc.name)} · ${escapeHtml(dateLabel)} at ${escapeHtml(slotObj.label)}</span>
          `;
          els.rescheduleConfirmBtn.disabled = false;
        } else {
          els.rescheduleTargetSummary.className = "slot-summary-box";
          els.rescheduleTargetSummary.innerHTML = `
            <span class="slot-summary-label">New Selected Slot</span>
            <span class="slot-summary-main">Choose an open slot below</span>
          `;
          els.rescheduleConfirmBtn.disabled = true;
        }
        return;
      }
    }

    els.schedulerCard.classList.remove("is-reschedule-mode");
    els.modeChip.className = "glass-chip glass-chip--soft";
    els.modeChip.textContent = "New appointment";
    els.bookingHeading.textContent = "Book an appointment";
    els.reschedulePanel.hidden = true;
    els.bookingPanel.hidden = false;

    if (slotObj && dateLabel) {
      els.selectedSlotSummary.className = "slot-summary-box slot-summary-box--ready";
      els.selectedSlotSummary.innerHTML = `
        <span class="slot-summary-label">Selected Slot</span>
        <span class="slot-summary-main">${escapeHtml(doc.name)} · ${escapeHtml(dateLabel)} at ${escapeHtml(slotObj.label)}</span>
      `;
      els.bookSubmitBtn.disabled = false;
    } else {
      els.selectedSlotSummary.className = "slot-summary-box";
      els.selectedSlotSummary.innerHTML = `
        <span class="slot-summary-label">Selected Slot</span>
        <span class="slot-summary-main">Choose an open slot below to book</span>
      `;
      els.bookSubmitBtn.disabled = true;
    }
  }

  function renderAppointmentRow(apt, options = {}) {
    const { readOnly = false } = options;
    const doc = DOCTOR_MAP.get(apt.doctorId);
    const slotObj = SLOT_MAP.get(apt.slot);
    const isConfirming = !readOnly && state.confirmCancelId === apt.id;
    const isRescheduling = !readOnly && state.rescheduleId === apt.id;
    const isHighlighted = state.highlightedAppointmentId === apt.id;

    const rowClasses = [
      "apt-row",
      readOnly ? "apt-row--readonly" : "",
      isHighlighted ? "is-highlighted" : "",
      isRescheduling ? "is-rescheduling" : ""
    ]
      .filter(Boolean)
      .join(" ");

    const actionsHtml = readOnly
      ? ""
      : `
        <div class="apt-row-actions">
          <button
            type="button"
            class="btn btn--secondary btn--sm"
            data-apt-action="reschedule"
            data-apt-id="${escapeHtml(apt.id)}"
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12.8 5.2H4.2l2.3-2.3M3.2 10.8h8.6l-2.3 2.3" />
            </svg>
            <span>${isRescheduling ? "Rescheduling…" : "Reschedule"}</span>
          </button>
          <button
            type="button"
            class="btn btn--ghost btn--sm"
            data-apt-action="ask-cancel"
            data-apt-id="${escapeHtml(apt.id)}"
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">
              <path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" />
            </svg>
            <span>Cancel</span>
          </button>
        </div>
      `;

    const confirmHtml = isConfirming
      ? `
        <div class="apt-confirm-bar">
          <span>Cancel this appointment and free the slot?</span>
          <div class="apt-confirm-btns">
            <button
              type="button"
              class="btn btn--danger btn--sm"
              data-apt-action="confirm-cancel"
              data-apt-id="${escapeHtml(apt.id)}"
            >Confirm Cancel</button>
            <button
              type="button"
              class="btn btn--secondary btn--sm"
              data-apt-action="keep-apt"
              data-apt-id="${escapeHtml(apt.id)}"
            >Keep</button>
          </div>
        </div>
      `
      : "";

    return `
      <li
        class="${rowClasses}"
        id="apt-row-${escapeHtml(apt.id)}"
        data-apt-id="${escapeHtml(apt.id)}"
        tabindex="-1"
      >
        <div class="apt-row-main">
          <div class="apt-row-info">
            <div class="apt-patient">${escapeHtml(apt.name)}</div>
            <div class="apt-phone tabular">${escapeHtml(formatPhoneDisplay(apt.phone))}</div>
            <div class="apt-meta">
              <span class="apt-meta-pill">${escapeHtml(doc ? doc.name : apt.doctorId)}</span>
              <span class="apt-meta-pill">${escapeHtml(formatDisplayDate(apt.date))}</span>
              <span class="apt-meta-pill tabular">${escapeHtml(slotObj ? slotObj.label : apt.slot)}</span>
            </div>
          </div>
          ${actionsHtml}
        </div>
        ${confirmHtml}
      </li>
    `;
  }

  function renderAppointmentsList(now = new Date()) {
    const todayStr = getLocalTodayStr(now);
    const sorted = sortAppointmentsChronologically(state.appointments);

    const todayList = [];
    const upcomingList = [];
    const earlierList = [];

    for (const apt of sorted) {
      if (apt.date === todayStr) {
        todayList.push(apt);
      } else if (apt.date > todayStr) {
        upcomingList.push(apt);
      } else {
        earlierList.push(apt);
      }
    }

    const wasEarlierOpen = Boolean(
      document.getElementById("earlier-details") &&
      document.getElementById("earlier-details").open
    );

    const renderGroup = (title, items, emptyText) => `
      <section class="apt-group">
        <div class="apt-group-header">
          <h3 class="apt-group-title">${title}</h3>
          <span class="apt-count-badge tabular">${items.length}</span>
        </div>
        ${items.length
        ? `<ul class="apt-list">${items.map((a) => renderAppointmentRow(a)).join("")}</ul>`
        : `<p class="apt-empty">${emptyText}</p>`
      }
      </section>
    `;

    const earlierHtml = `
      <details id="earlier-details" class="earlier-details" ${wasEarlierOpen ? "open" : ""}>
        <summary class="earlier-summary">
          <span class="earlier-summary-left">
            <svg class="earlier-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 3.5L10.5 8 6 12.5" />
            </svg>
            <span>Earlier (Read-only)</span>
          </span>
          <span class="apt-count-badge tabular">${earlierList.length}</span>
        </summary>
        <div class="earlier-body">
          ${earlierList.length
        ? `<ul class="apt-list">${earlierList.map((a) => renderAppointmentRow(a, { readOnly: true })).join("")}</ul>`
        : `<p class="apt-empty">No appointments from earlier dates.</p>`
      }
        </div>
      </details>
    `;

    const emptyBanner =
      todayList.length === 0 && upcomingList.length === 0
        ? `
          <div class="empty-ledger-illustration">
            ${getEmptyLedgerSvg()}
            <p>No appointments yet. Pick an open time below to book a patient.</p>
          </div>
        `
        : "";

    els.appointmentsContainer.innerHTML =
      emptyBanner +
      renderGroup("Today", todayList, "No appointments scheduled for today yet.") +
      renderGroup("Upcoming", upcomingList, "No upcoming appointments scheduled.") +
      earlierHtml;
  }

  function renderAll(now = new Date(), options = {}) {
    const { preserveFocus = true } = options;
    const focusAnchor = preserveFocus ? captureFocusAnchor() : null;

    renderClockAndSummary(now);
    renderDoctors(now);
    renderDayView(now);
    renderActionPanels();
    renderAppointmentsList(now);

    if (focusAnchor) {
      restoreFocusAnchor(focusAnchor);
    }
  }

  /* ---------- Feedback Helpers ---------- */

  function announceAction(message) {
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    els.liveAnnouncer.innerHTML = `${getSuccessMomentSvg()}<span>${escapeHtml(message)}</span>`;
    els.liveAnnouncer.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      els.liveAnnouncer.classList.remove("is-visible");
      els.liveAnnouncer.textContent = "";
    }, 5000);
  }

  function setFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.classList.add("is-invalid");
      inputEl.setAttribute("aria-invalid", "true");
      errorEl.hidden = false;
      errorEl.textContent = message;
    } else {
      inputEl.classList.remove("is-invalid");
      inputEl.removeAttribute("aria-invalid");
      errorEl.hidden = true;
      errorEl.textContent = "";
    }
  }

  function setBookingFeedback(message) {
    if (message) {
      els.bookingFeedback.hidden = false;
      els.bookingFeedback.textContent = message;
    } else {
      els.bookingFeedback.hidden = true;
      els.bookingFeedback.textContent = "";
    }
  }

  function setRescheduleFeedback(message) {
    if (message) {
      els.rescheduleFeedback.hidden = false;
      els.rescheduleFeedback.textContent = message;
    } else {
      els.rescheduleFeedback.hidden = true;
      els.rescheduleFeedback.textContent = "";
    }
  }

  function checkAndClearInvalidSelection(now = new Date()) {
    if (!state.selectedSlot) {
      state.dayViewNotice = null;
      return;
    }

    const slotObj = SLOT_MAP.get(state.selectedSlot);
    if (!slotObj) {
      state.selectedSlot = null;
      state.dayViewNotice = null;
      return;
    }

    const doc = DOCTOR_MAP.get(state.selectedDoctorId);
    const status = getSlotStatus(doc.id, state.selectedDate, slotObj, now);

    if (status.state !== "available") {
      const prevTime = slotObj.label;
      state.selectedSlot = null;

      if (status.state === "booked") {
        state.dayViewNotice = {
          type: "info",
          text: `Cleared ${prevTime} selection because it is already booked for ${doc.name} on ${formatDisplayDate(state.selectedDate)}.`
        };
      } else if (status.state === "past") {
        state.dayViewNotice = {
          type: "info",
          text: `Cleared ${prevTime} selection because that time has already started or passed today.`
        };
      } else {
        state.dayViewNotice = null;
      }
    } else {
      state.dayViewNotice = null;
    }
  }

  function focusAndHighlightAppointment(aptId) {
    state.highlightedAppointmentId = aptId;
    renderAppointmentsList();
    const row = document.getElementById(`apt-row-${aptId}`);
    if (row) {
      row.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
      row.focus({ preventScroll: true });
    }
    if (highlightTimer) {
      window.clearTimeout(highlightTimer);
    }
    highlightTimer = window.setTimeout(() => {
      state.highlightedAppointmentId = null;
      const currentRow = document.getElementById(`apt-row-${aptId}`);
      if (currentRow) {
        currentRow.classList.remove("is-highlighted");
      }
    }, 1800);
  }

  /* ---------- Event Handlers ---------- */

  function handleDoctorChange(doctorId) {
    if (!DOCTOR_MAP.has(doctorId) || doctorId === state.selectedDoctorId) return;
    state.selectedDoctorId = doctorId;
    setBookingFeedback("");
    setRescheduleFeedback("");
    checkAndClearInvalidSelection();
    renderAll();
  }

  function handleDateChange(newDateStr) {
    if (newDateStr === state.selectedDate) return;
    state.selectedDate = newDateStr;
    setBookingFeedback("");
    setRescheduleFeedback("");
    checkAndClearInvalidSelection();
    renderAll();
  }

  function handleSlotClick(buttonEl) {
    const action = buttonEl.getAttribute("data-slot-action");
    const slotTime = buttonEl.getAttribute("data-slot");
    const now = new Date();

    if (action === "select-available") {
      const slotObj = SLOT_MAP.get(slotTime);
      if (!slotObj) return;
      const status = getSlotStatus(state.selectedDoctorId, state.selectedDate, slotObj, now);
      if (status.state !== "available") {
        checkAndClearInvalidSelection(now);
        renderAll(now);
        return;
      }

      const anchor = captureFocusAnchor();
      state.selectedSlot = state.selectedSlot === slotTime ? null : slotTime;
      state.dayViewNotice = null;
      setBookingFeedback("");
      setRescheduleFeedback("");
      renderDayView(now);
      renderActionPanels();
      restoreFocusAnchor(anchor);
      return;
    }

    if (action === "view-booked") {
      const aptId = buttonEl.getAttribute("data-appointment-id");
      if (state.rescheduleId && aptId === state.rescheduleId) {
        setRescheduleFeedback(
          "This is the appointment's current slot. Please select a different available slot to reschedule."
        );
        return;
      }
      if (aptId) {
        focusAndHighlightAppointment(aptId);
      }
    }
  }

  function scrollToAndFocusInvalidField(fieldEl) {
    if (!fieldEl) return;
    fieldEl.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    fieldEl.focus({ preventScroll: true });
  }

  function handleBookingSubmit(event) {
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    if (state.isSubmitting || state.rescheduleId) return;

    state.isSubmitting = true;
    try {
      const now = new Date();
      setBookingFeedback("");
      state.selectedDate = els.dateInput.value;

      const nameCheck = normalizeName(els.nameInput.value);
      setFieldError(els.nameInput, els.nameError, nameCheck.valid ? "" : nameCheck.error);

      const phoneCheck = normalizePhone(els.phoneInput.value);
      setFieldError(els.phoneInput, els.phoneError, phoneCheck.valid ? "" : phoneCheck.error);

      if (!nameCheck.valid || !phoneCheck.valid) {
        scrollToAndFocusInvalidField(!nameCheck.valid ? els.nameInput : els.phoneInput);
        return;
      }

      if (!state.selectedSlot) {
        setBookingFeedback("Please choose an open slot below first.");
        return;
      }

      const check = validateBookingCandidate({
        doctorId: state.selectedDoctorId,
        date: state.selectedDate,
        slot: state.selectedSlot,
        phone: phoneCheck.value,
        now
      });

      if (!check.ok) {
        setBookingFeedback(check.message);
        if (check.staleSlot) {
          state.selectedSlot = null;
          renderAll(now, { preserveFocus: false });
          focusSelectedDoctorChip();
        }
        return;
      }

      const bookedSlot = state.selectedSlot;
      const newAppointment = {
        id: createAppointmentId(),
        doctorId: state.selectedDoctorId,
        date: state.selectedDate,
        slot: bookedSlot,
        name: nameCheck.value,
        phone: phoneCheck.value,
        createdAt: Date.now()
      };

      state.appointments.push(newAppointment);
      saveAppointmentsToStorage(state.appointments);

      const doc = DOCTOR_MAP.get(newAppointment.doctorId);
      const slotObj = SLOT_MAP.get(newAppointment.slot);
      const bookedSummary = `${newAppointment.name} booked with ${doc.name} on ${formatDisplayDate(newAppointment.date)} at ${slotObj.label}.`;

      state.selectedSlot = null;
      state.dayViewNotice = null;
      els.bookingForm.reset();
      setFieldError(els.nameInput, els.nameError, "");
      setFieldError(els.phoneInput, els.phoneError, "");
      setBookingFeedback("");

      renderAll(now, { preserveFocus: false });
      announceAction(bookedSummary);
      focusSlotTileOrDoctorChip(bookedSlot);
    } finally {
      state.isSubmitting = false;
    }
  }

  function startReschedule(aptId) {
    const apt = state.appointments.find((a) => a.id === aptId);
    if (!apt) return;

    state.confirmCancelId = null;
    state.rescheduleId = apt.id;
    state.selectedDoctorId = apt.doctorId;
    state.selectedDate = apt.date;
    els.dateInput.value = apt.date;
    state.selectedSlot = null;
    state.dayViewNotice = null;
    setRescheduleFeedback("");
    setBookingFeedback("");

    renderAll(new Date(), { preserveFocus: false });
    els.reschedulePanel.focus({ preventScroll: true });
  }

  function exitReschedule() {
    const exitedAptId = state.rescheduleId;
    state.rescheduleId = null;
    state.selectedSlot = null;
    state.dayViewNotice = null;
    setRescheduleFeedback("");
    renderAll(new Date(), { preserveFocus: false });

    if (exitedAptId) {
      const reschedBtn = els.appointmentsContainer.querySelector(
        `button[data-apt-action="reschedule"][data-apt-id="${CSS.escape(exitedAptId)}"]`
      );
      if (reschedBtn && typeof reschedBtn.focus === "function") {
        reschedBtn.focus({ preventScroll: true });
        return;
      }
    }
    focusSelectedDoctorChip();
  }

  function handleConfirmReschedule() {
    if (state.isSubmitting || !state.rescheduleId) return;
    state.isSubmitting = true;

    try {
      const now = new Date();
      setRescheduleFeedback("");
      state.selectedDate = els.dateInput.value;

      const targetIndex = state.appointments.findIndex((a) => a.id === state.rescheduleId);
      if (targetIndex === -1) {
        exitReschedule();
        return;
      }

      const originalApt = state.appointments[targetIndex];
      if (!state.selectedSlot) {
        setRescheduleFeedback("Please choose a new open slot below first.");
        return;
      }

      if (
        state.selectedDoctorId === originalApt.doctorId &&
        state.selectedDate === originalApt.date &&
        state.selectedSlot === originalApt.slot
      ) {
        setRescheduleFeedback("This is already the current slot. Please select a different slot.");
        return;
      }

      const check = validateBookingCandidate({
        doctorId: state.selectedDoctorId,
        date: state.selectedDate,
        slot: state.selectedSlot,
        phone: originalApt.phone,
        excludeId: originalApt.id,
        now
      });

      if (!check.ok) {
        setRescheduleFeedback(check.message);
        if (check.staleSlot) {
          state.selectedSlot = null;
          renderAll(now, { preserveFocus: false });
          focusSelectedDoctorChip();
        }
        return;
      }

      const movedSlot = state.selectedSlot;
      const updatedApt = {
        ...originalApt,
        doctorId: state.selectedDoctorId,
        date: state.selectedDate,
        slot: movedSlot
      };

      const nextAppointments = [...state.appointments];
      nextAppointments[targetIndex] = updatedApt;
      state.appointments = nextAppointments;
      saveAppointmentsToStorage(state.appointments);

      const newDoc = DOCTOR_MAP.get(updatedApt.doctorId);
      const newSlot = SLOT_MAP.get(updatedApt.slot);
      const msg = `Rescheduled ${updatedApt.name} to ${newDoc.name} on ${formatDisplayDate(updatedApt.date)} at ${newSlot.label}.`;

      state.rescheduleId = null;
      state.selectedSlot = null;
      state.dayViewNotice = null;
      setRescheduleFeedback("");

      renderAll(now, { preserveFocus: false });
      announceAction(msg);
      focusSlotTileOrDoctorChip(movedSlot);
    } finally {
      state.isSubmitting = false;
    }
  }

  function handleConfirmCancel(aptId) {
    if (state.isSubmitting) return;
    state.isSubmitting = true;

    try {
      const target = state.appointments.find((a) => a.id === aptId);
      if (!target) {
        state.confirmCancelId = null;
        renderAll(new Date(), { preserveFocus: false });
        focusSelectedDoctorChip();
        return;
      }

      state.appointments = state.appointments.filter((a) => a.id !== aptId);
      state.confirmCancelId = null;

      if (state.rescheduleId === aptId) {
        state.rescheduleId = null;
        state.selectedSlot = null;
        setRescheduleFeedback("");
      }

      saveAppointmentsToStorage(state.appointments);

      const slotObj = SLOT_MAP.get(target.slot);
      renderAll(new Date(), { preserveFocus: false });
      announceAction(
        `Cancelled ${target.name}'s ${slotObj ? slotObj.label : target.slot} appointment. Slot is now available.`
      );

      if (
        target.doctorId === state.selectedDoctorId &&
        target.date === state.selectedDate
      ) {
        focusSlotTileOrDoctorChip(target.slot);
      } else if (els.scheduleListHeading && typeof els.scheduleListHeading.focus === "function") {
        els.scheduleListHeading.focus({ preventScroll: true });
      } else {
        focusSelectedDoctorChip();
      }
    } finally {
      state.isSubmitting = false;
    }
  }

  /* ---------- Interactive Depth (Fine Pointer Only, ~1.5deg Card / ~3deg Tiles) ---------- */

  function initInteractiveDepth() {
    const finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!finePointer || prefersReducedMotion() || isTouchEnvironment()) return;

    const attachSurfaceGlow = (el, maxTiltDeg) => {
      if (!el) return;
      let rafId = null;
      let latestEvent = null;

      el.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        latestEvent = e;
        if (rafId) return;

        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          if (!latestEvent) return;
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;

          const relX = (latestEvent.clientX - rect.left) / rect.width;
          const relY = (latestEvent.clientY - rect.top) / rect.height;
          const tiltY = (relX - 0.5) * maxTiltDeg * 2;
          const tiltX = (0.5 - relY) * maxTiltDeg * 2;

          el.style.setProperty("--glow-x", `${(relX * 100).toFixed(1)}%`);
          el.style.setProperty("--glow-y", `${(relY * 100).toFixed(1)}%`);
          el.style.setProperty("--glow-opacity", "1");
          el.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
          el.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
        });
      });

      el.addEventListener("pointerleave", () => {
        el.style.setProperty("--glow-opacity", "0");
        el.style.setProperty("--tilt-x", "0deg");
        el.style.setProperty("--tilt-y", "0deg");
      });
    };

    attachSurfaceGlow(els.schedulerCard, 1.5);

    let activeTile = null;
    let tileRaf = null;
    let lastTileEvent = null;

    const resetTile = (tile) => {
      if (!tile) return;
      tile.style.removeProperty("--glow-opacity");
      tile.style.removeProperty("--tilt-x");
      tile.style.removeProperty("--tilt-y");
    };

    els.slotGridContainer.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const tile = e.target.closest(".slot-btn--available");
      if (activeTile && activeTile !== tile) {
        resetTile(activeTile);
      }
      activeTile = tile;
      if (!tile) return;

      lastTileEvent = e;
      if (tileRaf) return;
      tileRaf = window.requestAnimationFrame(() => {
        tileRaf = null;
        if (!activeTile || !lastTileEvent) return;
        const rect = activeTile.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const relX = (lastTileEvent.clientX - rect.left) / rect.width;
        const relY = (lastTileEvent.clientY - rect.top) / rect.height;
        const tiltY = (relX - 0.5) * 6.0;
        const tiltX = (0.5 - relY) * 6.0;

        activeTile.style.setProperty("--glow-x", `${(relX * 100).toFixed(1)}%`);
        activeTile.style.setProperty("--glow-y", `${(relY * 100).toFixed(1)}%`);
        activeTile.style.setProperty("--glow-opacity", "1");
        activeTile.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
        activeTile.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
      });
    });

    els.slotGridContainer.addEventListener("pointerleave", () => {
      resetTile(activeTile);
      activeTile = null;
    });
  }

  /* ---------- Event Wiring (Single Delegation Setup) ---------- */

  function bindEvents() {
    els.doctorSelector.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-doctor-id]");
      if (!btn) return;
      handleDoctorChange(btn.getAttribute("data-doctor-id"));
    });

    els.doctorSelector.addEventListener("keydown", (e) => {
      const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
      if (!keys.includes(e.key)) return;
      const btn = e.target.closest("[data-doctor-id]");
      if (!btn) return;

      e.preventDefault();
      const idx = DOCTORS.findIndex((d) => d.id === btn.getAttribute("data-doctor-id"));
      if (idx === -1) return;
      const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      const nextIdx = (idx + dir + DOCTORS.length) % DOCTORS.length;
      const nextDoc = DOCTORS[nextIdx];
      handleDoctorChange(nextDoc.id);
      const nextBtn = els.doctorSelector.querySelector(`[data-doctor-id="${nextDoc.id}"]`);
      if (nextBtn) nextBtn.focus();
    });

    els.dateInput.addEventListener("change", (e) => {
      handleDateChange(e.target.value);
    });

    els.dateInput.addEventListener("input", (e) => {
      const val = e.target.value;
      if (isCompletePlausibleDateStr(val)) {
        handleDateChange(val);
      }
    });

    els.btnToday.addEventListener("click", () => {
      const todayStr = getLocalTodayStr();
      els.dateInput.value = todayStr;
      handleDateChange(todayStr);
    });

    els.btnNextOpen.addEventListener("click", () => {
      const nextOpen = findNextOpenDateStr(state.selectedDate);
      els.dateInput.value = nextOpen;
      handleDateChange(nextOpen);
    });

    els.slotGridContainer.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-slot-action]");
      if (!btn || btn.disabled) return;
      handleSlotClick(btn);
    });

    els.dayviewActionBtn.addEventListener("click", () => {
      if (state.rescheduleId) {
        handleConfirmReschedule();
      } else {
        handleBookingSubmit(null);
      }
    });

    els.nameInput.addEventListener("blur", () => {
      const res = normalizeName(els.nameInput.value);
      setFieldError(els.nameInput, els.nameError, res.valid ? "" : res.error);
    });

    els.nameInput.addEventListener("input", () => {
      if (els.nameInput.classList.contains("is-invalid")) {
        const res = normalizeName(els.nameInput.value);
        if (res.valid) setFieldError(els.nameInput, els.nameError, "");
      }
      setBookingFeedback("");
    });

    els.phoneInput.addEventListener("blur", () => {
      const res = normalizePhone(els.phoneInput.value);
      setFieldError(els.phoneInput, els.phoneError, res.valid ? "" : res.error);
    });

    els.phoneInput.addEventListener("input", () => {
      if (els.phoneInput.classList.contains("is-invalid")) {
        const res = normalizePhone(els.phoneInput.value);
        if (res.valid) setFieldError(els.phoneInput, els.phoneError, "");
      }
      setBookingFeedback("");
    });

    els.bookingForm.addEventListener("submit", handleBookingSubmit);

    els.rescheduleConfirmBtn.addEventListener("click", handleConfirmReschedule);
    els.rescheduleKeepBtn.addEventListener("click", exitReschedule);
    els.rescheduleCancelBtn.addEventListener("click", exitReschedule);

    els.appointmentsContainer.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-apt-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-apt-action");
      const aptId = btn.getAttribute("data-apt-id");
      if (!aptId) return;

      if (action === "ask-cancel") {
        state.confirmCancelId = aptId;
        renderAppointmentsList();
        const confirmBtn = els.appointmentsContainer.querySelector(
          `button[data-apt-action="confirm-cancel"][data-apt-id="${CSS.escape(aptId)}"]`
        );
        if (confirmBtn) confirmBtn.focus();
      } else if (action === "keep-apt") {
        state.confirmCancelId = null;
        renderAppointmentsList();
        const cancelBtn = els.appointmentsContainer.querySelector(
          `button[data-apt-action="ask-cancel"][data-apt-id="${CSS.escape(aptId)}"]`
        );
        if (cancelBtn) cancelBtn.focus();
      } else if (action === "confirm-cancel") {
        handleConfirmCancel(aptId);
      } else if (action === "reschedule") {
        startReschedule(aptId);
      }
    });

    window.addEventListener("storage", (e) => {
      if (e.key !== STORAGE_KEY) return;
      const loaded = loadAppointmentsFromStorage();
      state.appointments = loaded.appointments;
      state.storageAvailable = loaded.storageAvailable;

      if (state.rescheduleId && !state.appointments.some((a) => a.id === state.rescheduleId)) {
        state.rescheduleId = null;
        state.selectedSlot = null;
        setRescheduleFeedback("");
      }
      if (state.confirmCancelId && !state.appointments.some((a) => a.id === state.confirmCancelId)) {
        state.confirmCancelId = null;
      }

      checkAndClearInvalidSelection();
      renderAll();
    });
  }

  /* ---------- Live 1-Second Clock Check (Re-renders Only on Minute Change) ---------- */

  function startClockTicker() {
    const tick = () => {
      const now = new Date();
      const signature = `${getLocalTodayStr(now)}-${now.getHours()}:${now.getMinutes()}`;
      if (signature !== state.lastTickSignature) {
        const prevDate = state.lastTickSignature.split("-").slice(0, 3).join("-");
        const currDate = getLocalTodayStr(now);
        state.lastTickSignature = signature;

        checkAndClearInvalidSelection(now);
        renderAll(now);

        if (prevDate && prevDate !== currDate) {
          announceAction("Date changed at midnight. Schedule and summaries updated.");
        }
      }
    };

    tick();
    window.setInterval(tick, 1000);

    document.addEventListener("visibilitychange", () => {
      document.body.classList.toggle("is-page-hidden", document.hidden);
      if (!document.hidden) {
        tick();
      }
    });
  }

  /* ---------- Init ---------- */

  function init() {
    const now = new Date();
    const todayStr = getLocalTodayStr(now);
    const loaded = loadAppointmentsFromStorage();

    state.appointments = loaded.appointments;
    state.storageAvailable = loaded.storageAvailable;
    state.selectedDate = todayStr;
    els.dateInput.value = todayStr;
    els.dateInput.min = todayStr;

    bindEvents();
    initInteractiveDepth();
    startClockTicker();
  }

  init();
})();
