(function () {
  "use strict";

  const STORE_KEY = "wayfarer.trips.v1";
  const CURRENT_SCHEMA = 1;
  const MILES_PER_KILOMETER = 0.6213711922;
  const LITERS_PER_GALLON = 3.785411784;
  const KILOMETERS_PER_MILE = 1 / MILES_PER_KILOMETER;
  const LITERS_PER_100KM_TO_MPG = 235.214583;
  const MAX_NEARBY_PLACES = 100;
  const EPA_VEHICLE_API = "https://www.fueleconomy.gov/ws/rest/vehicle";
  const PHOTON_ENDPOINT = "https://photon.komoot.io/api/";
  const GEOAPIFY_ENDPOINT = "https://api.geoapify.com/v2/places";
  const GEOAPIFY_API_KEY_STORAGE = "wayfarer.geoapify.apiKey.v1";
  const RETRYABLE_OVERPASS_STATUS_CODES = new Set([429, 502, 503, 504]);
  const OVERPASS_ENDPOINTS = [
    { name: "OpenStreetMap Overpass API", url: "https://overpass-api.de/api/interpreter", retryDelaysMs: [1000, 2000] },
    { name: "OpenStreetMap France", url: "https://overpass.openstreetmap.fr/api/interpreter" },
    { name: "OpenStreetMap Switzerland", url: "https://overpass.osm.ch/api/interpreter" },
    { name: "VK Maps Overpass API", url: "https://maps.vk.com/osm/tools/overpass/api/interpreter", retryDelaysMs: [1000] }
  ];
  const MIN_VEHICLE_YEAR = 2000;
  const DEFAULT_PACKING = [
    "Driver's license",
    "Phone charger",
    "Water bottles",
    "Sunglasses",
    "First-aid kit",
    "Snacks"
  ];
  const STOP_LABELS = {
    rest: "Rest break",
    meal: "Meal",
    fuel: "Fuel stop",
    overnight: "Overnight",
    sightseeing: "Sightseeing",
    attraction: "Attraction",
    custom: "Custom stop"
  };
  const PLACE_CATEGORIES = {
    fuel: {
      label: "Gas stations",
      marker: "G",
      stopType: "fuel",
      durationMinutes: 15,
      durationUnit: "minutes",
      filters: ["[amenity=fuel]"]
    },
    fastfood: {
      label: "Fast food",
      marker: "F",
      stopType: "meal",
      durationMinutes: 45,
      durationUnit: "minutes",
      filters: ["[amenity=fast_food]"]
    },
    restaurants: {
      label: "Restaurants & cafes",
      marker: "R",
      stopType: "meal",
      durationMinutes: 60,
      durationUnit: "minutes",
      filters: ["[amenity=restaurant]", "[amenity=cafe]"]
    },
    hotels: {
      label: "Hotels",
      marker: "H",
      stopType: "overnight",
      durationMinutes: 8 * 60,
      durationUnit: "hours",
      filters: ["[tourism~\"^(hotel|motel|hostel|guest_house)$\"]"]
    },
    restareas: {
      label: "Rest areas",
      marker: "S",
      stopType: "rest",
      durationMinutes: 15,
      durationUnit: "minutes",
      filters: ["[highway~\"^(services|rest_area)$\"]"]
    },
    attractions: {
      label: "Attractions",
      marker: "A",
      stopType: "sightseeing",
      durationMinutes: 60,
      durationUnit: "hours",
      filters: ["[tourism~\"^(attraction|museum|viewpoint|zoo|theme_park)$\"]"]
    },
    businesses: {
      label: "Businesses",
      marker: "B",
      stopType: "custom",
      durationMinutes: 30,
      durationUnit: "minutes",
      filters: []
    }
  };
  const GEOAPIFY_CATEGORIES = {
    fuel: ["service.vehicle.fuel"],
    fastfood: ["catering.fast_food"],
    restaurants: ["catering.restaurant", "catering.cafe"],
    hotels: ["accommodation"],
    restareas: [],
    attractions: ["tourism", "entertainment", "leisure", "natural", "national_park"]
  };
  const GEOAPIFY_NAMED_SEARCH_CATEGORIES = [
    "commercial",
    "service.vehicle.fuel",
    "catering",
    "accommodation",
    "tourism",
    "leisure",
    "entertainment",
    "natural",
    "national_park",
    "parking"
  ];
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  let state = createDemoTrip();
  let savedTrips = [];
  let dirty = false;
  let map = null;
  let mapLayers = null;
  let placeLayers = null;
  let detourLayers = null;
  let nearbyPlaces = [];
  let placeResultsCategory = null;
  let placeResultsQuery = "";
  let placeResultsRadius = null;
  let placeResultsProvider = "";
  let placeSearchStatus = "Search near your planned route to see nearby options and map pins.";
  let geoapifyApiKey = "";
  let selectedPlaceCategory = "fuel";
  let selectedPlaceId = null;
  let selectedDetour = null;
  let placeSearchToken = 0;
  let pendingStopPlace = null;
  let lastGeocodeAt = 0;
  let chosenLocationIndex = 0;
  let chooseLocationResolve = null;
  let routeAlternatives = [];
  let vehicleLookupVersion = 0;
  const vehicleMenuCache = new Map();

  function makeId() {
    return typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `trip-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function localDateTimeValue(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function createDemoTrip() {
    const departure = new Date();
    departure.setDate(departure.getDate() + 1);
    departure.setHours(8, 0, 0, 0);
    return {
      schemaVersion: CURRENT_SCHEMA,
      id: makeId(),
      name: "California coast getaway",
      units: "us",
      origin: {
        id: "origin",
        name: "San Francisco, CA",
        address: "San Francisco, California",
        lat: 37.7749,
        lon: -122.4194,
        geocodeStatus: "demo"
      },
      destination: {
        id: "destination",
        name: "Los Angeles, CA",
        address: "Los Angeles, California",
        lat: 34.0522,
        lon: -118.2437,
        geocodeStatus: "demo"
      },
      departureTime: localDateTimeValue(departure),
      routePreference: "fastest",
      maxDrivingHours: 2,
      minimumBreakMinutes: 15,
      route: {
        distanceMiles: 382,
        durationSeconds: 5 * 3600 + 54 * 60,
        status: "demo",
        provider: "Sample route",
        retrievedAt: null,
        geometry: [],
        legs: [
          { distanceMiles: 195, durationSeconds: 2 * 3600 + 55 * 60 },
          { distanceMiles: 187, durationSeconds: 2 * 3600 + 59 * 60 }
        ],
        alternatives: []
      },
      stops: [{
        id: makeId(),
        name: "",
        address: "",
        lat: null,
        lon: null,
        geocodeStatus: "unavailable",
        type: "rest",
        durationMinutes: 15,
        durationUnit: "minutes",
        isWaypoint: true,
        isOvernight: false,
        fuelAddedGallons: 0,
        lodgingCost: 0,
        notes: ""
      }],
      vehicle: {
        name: "The road trip car",
        fuelEconomyMpg: 24,
        tankGallons: 14,
        currentGallons: 11,
        reserveGallons: 1.4,
        epaSelection: null
      },
      budget: {
        travelers: 2,
        fuelPricePerGallon: 4.25,
        foodCost: 90,
        lodgingCost: 0,
        tollCost: 0,
        miscellaneousCost: 25
      },
      packingItems: DEFAULT_PACKING.map((name, index) => ({
        id: `packing-${index}`,
        name,
        checked: index < 2,
        isCustom: false
      })),
      updatedAt: new Date().toISOString()
    };
  }

  function showAlert(message, kind) {
    const alert = $("#app-alert");
    alert.textContent = message;
    alert.classList.toggle("error", kind === "error");
    alert.hidden = false;
  }

  function clearAlert() {
    $("#app-alert").hidden = true;
    $("#app-alert").textContent = "";
    $("#app-alert").classList.remove("error");
  }

  function markDirty(message) {
    dirty = true;
    $("#save-trip").setAttribute("aria-label", "Save changes to this trip");
    showAlert(message || "Unsaved changes — save this trip to keep it in this browser.", "info");
  }

  function valueNumber(input, fallback) {
    if (!input || input.value.trim() === "") return fallback;
    const number = Number(input.value);
    return Number.isFinite(number) ? number : fallback;
  }

  function formatDistance(miles, compact) {
    const value = state.units === "metric" ? miles * KILOMETERS_PER_MILE : miles;
    const unit = state.units === "metric" ? "km" : "mi";
    return `${formatNumber(value, 0)} ${unit}`;
  }

  function formatNumber(value, digits) {
    return new Intl.NumberFormat(undefined, {
      maximumFractionDigits: digits === undefined ? 1 : digits,
      minimumFractionDigits: 0
    }).format(Number.isFinite(value) ? value : 0);
  }

  function formatDuration(seconds) {
    const totalMinutes = Math.max(0, Math.round((seconds || 0) / 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (!hours) return `${minutes} min`;
    if (!minutes) return `${hours} hr`;
    return `${hours} hr ${String(minutes).padStart(2, "0")} min`;
  }

  function formatStopDuration(minutes) {
    return formatDuration(Math.max(0, Number(minutes) || 0) * 60);
  }

  function formatClock(date) {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  }

  function formatShortDateTime(date) {
    return new Intl.DateTimeFormat(undefined, {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
    }).format(date);
  }

  function formatDateLabel(date) {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (date.toDateString() === now.toDateString()) return `Today, ${formatClock(date)}`;
    if (date.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${formatClock(date)}`;
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
  }

  function displayFuel(gallons) {
    return state.units === "metric" ? gallons * LITERS_PER_GALLON : gallons;
  }

  function displayEconomy(mpg) {
    return state.units === "metric" ? LITERS_PER_100KM_TO_MPG / mpg : mpg;
  }

  function displayFuelUnit() {
    return state.units === "metric" ? "L" : "gal";
  }

  function displayEconomyUnit() {
    return state.units === "metric" ? "L/100 km" : "MPG";
  }

  function displayPrice(perGallon) {
    return state.units === "metric" ? perGallon / LITERS_PER_GALLON : perGallon;
  }

  function readFuelEconomy() {
    const raw = $("#fuel-economy").value.trim();
    if (!raw) return NaN;
    const input = Number(raw);
    if (!Number.isFinite(input)) return NaN;
    if (input <= 0) return NaN;
    return state.units === "metric" ? LITERS_PER_100KM_TO_MPG / input : input;
  }

  function readFuelVolume(input) {
    const raw = input.value.trim();
    if (!raw) return NaN;
    const value = Number(raw);
    if (!Number.isFinite(value)) return NaN;
    return state.units === "metric" ? value / LITERS_PER_GALLON : value;
  }

  function currentRouteMiles() {
    return Math.max(0, Number(state.route.distanceMiles) || 0);
  }

  function routeLegs() {
    const count = state.stops.length + 1;
    if (Array.isArray(state.route.legs) && state.route.legs.length === count) {
      return state.route.legs.map((leg) => ({
        distanceMiles: Math.max(0, Number(leg.distanceMiles) || 0),
        durationSeconds: Math.max(0, Number(leg.durationSeconds) || 0)
      }));
    }

    const points = [state.origin, ...state.stops, state.destination];
    const weights = points.slice(1).map((point, index) => {
      const previous = points[index];
      if (hasCoordinates(previous) && hasCoordinates(point)) {
        return Math.max(1, haversineMiles(previous, point));
      }
      return 1;
    });
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
    return weights.map((weight) => ({
      distanceMiles: currentRouteMiles() * weight / totalWeight,
      durationSeconds: state.route.durationSeconds * weight / totalWeight
    }));
  }

  function hasCoordinates(location) {
    return location && location.lat !== null && location.lat !== "" && location.lat !== undefined &&
      location.lon !== null && location.lon !== "" && location.lon !== undefined &&
      Number.isFinite(Number(location.lat)) && Number.isFinite(Number(location.lon));
  }

  function haversineMiles(a, b) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const dLat = radians(b.lat - a.lat);
    const dLon = radians(b.lon - a.lon);
    const lat1 = radians(a.lat);
    const lat2 = radians(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function calculateFuel() {
    const mpg = Number(state.vehicle.fuelEconomyMpg);
    const current = Number(state.vehicle.currentGallons);
    const reserve = Number(state.vehicle.reserveGallons);
    const tank = Number(state.vehicle.tankGallons);
    if (!Number.isFinite(mpg) || mpg <= 0) {
      return {
        valid: false,
        rangeMiles: 0,
        fullRangeMiles: null,
        fuelRequired: null,
        fuelCost: null,
        fuelToBuy: null,
        advice: "Select an EPA vehicle or enter fuel economy manually to estimate fuel."
      };
    }

    const totalMiles = currentRouteMiles();
    const totalFuelRequired = totalMiles / mpg;
    const fuelCost = Number.isFinite(state.budget.fuelPricePerGallon)
      ? totalFuelRequired * state.budget.fuelPricePerGallon
      : null;
    const hasTank = Number.isFinite(tank) && tank > 0;
    const hasCurrent = state.vehicle.currentGallons !== null && Number.isFinite(current) && current >= 0;
    const hasReserve = state.vehicle.reserveGallons !== null && Number.isFinite(reserve) && reserve >= 0;
    if (!hasTank || !hasCurrent || !hasReserve) {
      return {
        valid: false,
        rangeMiles: 0,
        fullRangeMiles: 0,
        fuelRequired: totalFuelRequired,
        fuelCost,
        fuelToBuy: null,
        advice: "Enter the tank capacity, current fuel, and your trip reserve to estimate driving range and refueling."
      };
    }

    const usableRangeMiles = Math.max(0, current - reserve) * mpg;
    let remainingFuel = current;
    let cumulativeMiles = 0;
    let recommendation = null;
    const legs = routeLegs();

    for (let index = 0; index < legs.length; index += 1) {
      const fuelStop = state.stops[index];
      const leg = legs[index];
      const fuelNeeded = leg.distanceMiles / mpg;
      if (remainingFuel - fuelNeeded < reserve - 0.00001) {
        recommendation = {
          beforeStop: fuelStop ? fuelStop.name : state.destination.name,
          remaining: Math.max(0, remainingFuel - fuelNeeded),
          atMiles: cumulativeMiles + leg.distanceMiles
        };
        break;
      }
      remainingFuel -= fuelNeeded;
      cumulativeMiles += leg.distanceMiles;
      if (fuelStop && fuelStop.type === "fuel" && Number(fuelStop.fuelAddedGallons) > 0) {
        remainingFuel = Math.min(tank, remainingFuel + Number(fuelStop.fuelAddedGallons));
      }
    }

    let advice;
    let safe = true;
    if (recommendation) {
      safe = false;
      advice = `Fuel stop needed before ${recommendation.beforeStop}. Projected fuel would fall below your ${formatNumber(displayFuel(reserve), 1)} ${displayFuelUnit()} reserve.`;
    } else {
      advice = `Current fuel covers the planned route while keeping your reserve. Refills are only counted when you enter an amount.`;
    }
    return {
      valid: true,
      rangeMiles: usableRangeMiles,
      fullRangeMiles: tank * mpg,
      fuelRequired: totalFuelRequired,
      fuelCost,
      fuelToBuy: Math.max(0, totalFuelRequired - current),
      recommendation,
      advice,
      safe
    };
  }

  function updateAllComputed() {
    renderRouteSummary();
    renderFuel();
    renderBudget();
    renderTimeline();
    renderMap(false);
  }

  function renderRouteSummary() {
    const distance = currentRouteMiles();
    $("#route-distance").innerHTML = `${formatNumber(state.units === "metric" ? distance * KILOMETERS_PER_MILE : distance, 0)} <small>${state.units === "metric" ? "km" : "mi"}</small>`;
    $("#route-duration").textContent = formatDuration(state.route.durationSeconds);
    const departure = new Date(state.departureTime);
    const arrival = new Date(departure.getTime() + state.route.durationSeconds * 1000 + totalStopSeconds());
    $("#route-arrival").textContent = Number.isNaN(arrival.getTime()) ? "Set departure" : formatDateLabel(arrival);
    $("#map-caption").innerHTML = `${escapeHTML(state.origin.name || "Starting point")} <span>→</span> ${escapeHTML(state.destination.name || "Destination")}`;
    const status = $("#route-status");
    const statusMap = {
      live: ["status-live", "Live route"],
      manual: ["status-manual", "Manual estimate"],
      cached: ["status-manual", "Cached route"],
      stale: ["status-manual", "Stale route"],
      demo: ["status-demo", "Sample estimate"],
      estimated: ["status-manual", "Estimated route"],
      unavailable: ["status-manual", "Route unavailable"]
    };
    const [className, label] = statusMap[state.route.status] || statusMap.estimated;
    status.className = `status-chip ${className}`;
    status.innerHTML = `<span class="status-dot"></span> ${label}`;
    const provider = state.route.provider ? `Provider: ${state.route.provider}.` : "";
    const retrieved = state.route.retrievedAt ? ` Retrieved ${formatShortDateTime(new Date(state.route.retrievedAt))}.` : "";
    const manual = state.route.status === "manual" ? " Manually entered values are estimates, not live directions." : "";
    const demo = state.route.status === "demo" ? " Sample route for preview. Calculate a route to request current directions." : "";
    $("#provider-note").textContent = `${provider}${retrieved}${manual}${demo}`.trim();
  }

  function renderFuel() {
    const result = calculateFuel();
    const unit = state.units === "metric" ? "km" : "mi";
    const range = result.rangeMiles * (state.units === "metric" ? KILOMETERS_PER_MILE : 1);
    const fullRange = (result.fullRangeMiles || 0) * (state.units === "metric" ? KILOMETERS_PER_MILE : 1);
    const fuelRequired = Number.isFinite(result.fuelRequired) ? displayFuel(result.fuelRequired) : null;
    const fuelToBuy = Number.isFinite(result.fuelToBuy) ? displayFuel(result.fuelToBuy) : null;
    $("#usable-range").innerHTML = result.valid ? `${formatNumber(range, 0)} <small>${unit}</small>` : "—";
    $("#full-tank-range").textContent = result.valid ? `${formatNumber(fullRange, 0)} ${unit}` : "—";
    $("#trip-fuel-required").textContent = fuelRequired === null ? "—" : `${formatNumber(fuelRequired, 1)} ${displayFuelUnit()}`;
    $("#fuel-to-buy").textContent = fuelToBuy === null ? "—" : `${formatNumber(fuelToBuy, 1)} ${displayFuelUnit()}`;
    const ratio = result.fullRangeMiles > 0 ? Math.min(1, result.rangeMiles / result.fullRangeMiles) : 0;
    $("#range-progress").style.width = `${Math.max(0, ratio * 100)}%`;
    const nextStop = state.stops.find((stop) => stop.isWaypoint) || state.destination;
    const distanceToNext = state.stops.length ? (routeLegs()[0] || {}).distanceMiles || 0 : currentRouteMiles();
    const nextDistance = distanceToNext * (state.units === "metric" ? KILOMETERS_PER_MILE : 1);
    $("#range-caption").textContent = !result.valid
      ? "Enter the remaining vehicle details to calculate range."
      : result.rangeMiles <= 0
      ? "Current fuel is at or below your reserve."
      : result.rangeMiles < distanceToNext
        ? `Less than the ${formatNumber(nextDistance, 0)} ${unit} to your next stop.`
        : "Your current fuel can cover this next stretch.";
    const advice = $("#fuel-advice");
    advice.textContent = result.advice;
    advice.classList.toggle("safe", result.safe);
  }

  function renderBudget() {
    const result = calculateFuel();
    const values = [
      result.fuelCost,
      Number(state.budget.foodCost) || 0,
      Number(state.budget.lodgingCost) || 0,
      Number(state.budget.tollCost) || 0,
      Number(state.budget.miscellaneousCost) || 0
    ];
    const total = values.every(Number.isFinite) ? values.reduce((sum, value) => sum + value, 0) : null;
    const travelers = Number(state.budget.travelers);
    $("#budget-total").textContent = total === null ? "—" : formatCurrency(total);
    $("#cost-per-person").textContent = total === null || travelers < 1 ? "—" : formatCurrency(total / travelers);
    $("#fuel-cost-note").textContent = result.fuelCost === null
      ? "Fuel cost not estimated — enter a fuel price to include it."
      : `Fuel ${formatCurrency(result.fuelCost)} · ${formatNumber(result.fuelRequired, 1)} ${displayFuelUnit()} estimated`;
  }

  function formatCurrency(amount) {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(amount);
  }

  function totalStopSeconds() {
    return state.stops.reduce((sum, stop) => sum + Math.max(0, Number(stop.durationMinutes) || 0) * 60, 0);
  }

  function renderTimeline() {
    const rows = $("#timeline-list");
    rows.replaceChildren();
    const legs = routeLegs();
    let elapsedSeconds = 0;
    let continuousSeconds = 0;
    const breakExceededAt = [];
    const departure = new Date(state.departureTime);
    const points = [{ type: "start", name: state.origin.name || "Starting point", detail: "Trip departure", time: departure, duration: "" }];

    state.stops.forEach((stop, index) => {
      const leg = legs[index] || { durationSeconds: 0, distanceMiles: 0 };
      elapsedSeconds += leg.durationSeconds;
      continuousSeconds += leg.durationSeconds;
      const arrival = new Date(departure.getTime() + elapsedSeconds * 1000);
      points.push({
        type: "stop",
        name: stop.name || "Planned stop",
        detail: `${STOP_LABELS[stop.type] || "Stop"} · ${formatStopDuration(stop.durationMinutes)}`,
        time: arrival,
        duration: `Drive ${formatDuration(leg.durationSeconds)}`,
        distanceMiles: leg.distanceMiles
      });
      if (state.maxDrivingHours !== null && continuousSeconds > (state.maxDrivingHours || 2) * 3600) {
        breakExceededAt.push(stop.name || "your next stop");
      }
      if (Number(stop.durationMinutes) >= state.minimumBreakMinutes && ["rest", "meal", "fuel", "overnight", "custom"].includes(stop.type)) {
        continuousSeconds = 0;
      }
      elapsedSeconds += Math.max(0, Number(stop.durationMinutes) || 0) * 60;
    });

    const finalLeg = legs[legs.length - 1] || { durationSeconds: 0, distanceMiles: 0 };
    elapsedSeconds += finalLeg.durationSeconds;
    continuousSeconds += finalLeg.durationSeconds;
    const arrival = new Date(departure.getTime() + elapsedSeconds * 1000);
    points.push({
      type: "destination",
      name: state.destination.name || "Destination",
      detail: "Trip arrival",
      time: arrival,
      duration: `Drive ${formatDuration(finalLeg.durationSeconds)}`,
      distanceMiles: finalLeg.distanceMiles
    });
    if (state.maxDrivingHours !== null && continuousSeconds > (state.maxDrivingHours || 2) * 3600) {
      breakExceededAt.push(state.destination.name || "your destination");
    }

    for (const point of points) {
      const row = document.createElement("div");
      row.className = `timeline-row ${point.type}`;
      const dot = document.createElement("span");
      dot.className = "timeline-dot";
      const time = document.createElement("span");
      time.className = "timeline-time";
      time.textContent = Number.isNaN(point.time.getTime()) ? "—" : formatClock(point.time);
      const place = document.createElement("span");
      place.className = "timeline-place";
      place.textContent = point.name;
      const detail = document.createElement("span");
      detail.className = "timeline-detail";
      detail.textContent = point.detail;
      place.append(detail);
      row.append(dot, time, place);
      if (point.duration) {
        const duration = document.createElement("span");
        duration.className = "timeline-duration";
        const driveTime = document.createElement("span");
        driveTime.textContent = point.duration;
        const distance = document.createElement("span");
        distance.className = "timeline-distance";
        distance.textContent = formatDistance(point.distanceMiles);
        duration.append(driveTime, distance);
        row.append(duration);
      }
      rows.append(row);
    }

    const total = state.route.durationSeconds + totalStopSeconds();
    $("#total-trip-time").textContent = formatDuration(total);
    const warning = $("#break-warning");
    if (breakExceededAt.length) {
      const intervals = breakExceededAt.map((name) => `before ${name}`).join("; ");
      warning.textContent = `Break recommended: driving intervals exceed ${state.maxDrivingHours} hours ${intervals}. Add a qualifying break to split each stretch.`;
      warning.hidden = false;
    } else {
      warning.hidden = true;
      warning.textContent = "";
    }
  }

  function renderStops() {
    const container = $("#stop-list");
    container.replaceChildren();
    $("#stop-count").textContent = String(state.stops.length);
    state.stops.forEach((stop, index) => {
      const row = document.createElement("div");
      row.className = "stop-item";
      row.dataset.stopId = stop.id;
      const marker = document.createElement("span");
      marker.className = "stop-marker";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = stop.type === "fuel" ? "⛽" : stop.type === "meal" ? "◒" : stop.type === "overnight" ? "⌂" : "⌖";
      const main = document.createElement("div");
      main.className = "stop-main";
      const name = document.createElement("input");
      name.className = "stop-name";
      name.value = stop.name;
      name.maxLength = 100;
      name.placeholder = "Enter a stop location";
      name.setAttribute("aria-label", `Stop ${index + 1} location`);
      name.dataset.stopField = "name";
      const sub = document.createElement("div");
      sub.className = "stop-sub";
      const type = document.createElement("select");
      type.className = "stop-type";
      type.setAttribute("aria-label", `Stop ${index + 1} type`);
      type.dataset.stopField = "type";
      Object.entries(STOP_LABELS).forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        option.selected = stop.type === value;
        type.append(option);
      });
      sub.append(type);
      main.append(name, sub);

      const duration = document.createElement("label");
      duration.className = "stop-duration";
      duration.textContent = "Duration";
      const durationControls = document.createElement("span");
      durationControls.className = "duration-controls";
      const durationInput = document.createElement("input");
      durationInput.type = "number";
      durationInput.min = "0";
      stop.durationUnit = stop.durationUnit === "hours" || stop.durationUnit === "minutes"
        ? stop.durationUnit
        : Number(stop.durationMinutes) >= 60 ? "hours" : "minutes";
      durationInput.max = stop.durationUnit === "hours" ? "168" : "10080";
      durationInput.step = stop.durationUnit === "hours" ? "0.25" : "1";
      durationInput.value = String(stop.durationUnit === "hours"
        ? Number(stop.durationMinutes) / 60
        : stop.durationMinutes);
      durationInput.setAttribute("aria-label", `Stop ${index + 1} duration`);
      durationInput.dataset.stopField = "durationValue";
      const durationUnit = document.createElement("select");
      durationUnit.setAttribute("aria-label", `Stop ${index + 1} duration unit`);
      durationUnit.dataset.stopField = "durationUnit";
      [["minutes", "minutes"], ["hours", "hours"]].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        option.selected = stop.durationUnit === value;
        durationUnit.append(option);
      });
      durationControls.append(durationInput, durationUnit);
      duration.append(durationControls);

      const actions = document.createElement("div");
      actions.className = "stop-actions";
      actions.append(
        stopAction("↑", `Move ${stop.name} up`, "up", index === 0),
        stopAction("↓", `Move ${stop.name} down`, "down", index === state.stops.length - 1),
        stopAction("×", `Remove ${stop.name}`, "remove", false, "remove")
      );
      row.append(marker, main, duration, actions);

      if (stop.type === "fuel") {
        const refill = document.createElement("label");
        refill.className = "stop-duration";
        refill.style.gridColumn = "2 / span 2";
        refill.textContent = `Fuel added (${displayFuelUnit()})`;
        const refillInput = document.createElement("input");
        refillInput.type = "number";
        refillInput.min = "0";
        refillInput.max = String(displayFuel(state.vehicle.tankGallons));
        refillInput.step = "0.1";
        refillInput.value = String(formatNumber(displayFuel(Number(stop.fuelAddedGallons) || 0), 1));
        refillInput.setAttribute("aria-label", `Fuel added at ${stop.name} in ${displayFuelUnit()}`);
        refillInput.dataset.stopField = "fuelAdded";
        refill.append(refillInput);
        row.append(refill);
      }
      container.append(row);
    });
  }

  function stopAction(label, text, action, disabled, extraClass) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `stop-action ${extraClass || ""}`;
    button.textContent = label;
    button.setAttribute("aria-label", text);
    button.dataset.stopAction = action;
    button.disabled = disabled;
    return button;
  }

  function renderPacking() {
    const container = $("#packing-list");
    container.replaceChildren();
    state.packingItems.forEach((item) => {
      const label = document.createElement("label");
      label.className = `packing-item${item.checked ? " checked" : ""}`;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(item.checked);
      checkbox.dataset.packingId = item.id;
      checkbox.setAttribute("aria-label", item.name);
      const name = document.createElement("span");
      name.textContent = item.name;
      label.append(checkbox, name);
      if (item.isCustom) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-packing";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove ${item.name}`);
        remove.dataset.removePacking = item.id;
        label.append(remove);
      }
      container.append(label);
    });
  }

  function renderSavedTrips() {
    const select = $("#saved-trips");
    const currentValue = select.value;
    select.replaceChildren(new Option("Saved trips", ""));
    savedTrips.forEach((trip) => {
      select.add(new Option(trip.name || "Untitled trip", trip.id));
    });
    if (savedTrips.some((trip) => trip.id === currentValue)) select.value = currentValue;
    $("#delete-trip").disabled = !savedTrips.some((trip) => trip.id === state.id);
  }

  function renderAlternativeRoutes() {
    const container = $("#route-alternatives");
    container.replaceChildren();
    if (routeAlternatives.length < 2) {
      container.hidden = true;
      return;
    }
    routeAlternatives.forEach((route, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "route-alternative";
      button.setAttribute("aria-pressed", index === state.route.alternativeIndex);
      button.textContent = `${index === 0 ? "Recommended" : `Option ${index + 1}`} · ${formatDistance(route.distanceMiles)} · ${formatDuration(route.durationSeconds)}`;
      button.addEventListener("click", () => selectAlternative(index));
      container.append(button);
    });
    container.hidden = false;
  }

  function setVehicleDataStatus(message, isError) {
    const status = $("#vehicle-data-status");
    status.textContent = message;
    status.classList.toggle("vehicle-data-error", Boolean(isError));
    $("#retry-vehicle-lookup").hidden = !isError;
  }

  function setVehicleMenu(select, items, placeholder) {
    select.replaceChildren(new Option(placeholder, ""));
    items.forEach((item) => select.add(new Option(item.text, item.value)));
    select.disabled = items.length === 0;
  }

  async function fetchVehicleMenu(path, params) {
    const url = new URL(`${EPA_VEHICLE_API}/${path}`);
    Object.entries({ ...params, format: "json" }).forEach(([key, value]) => {
      url.searchParams.set(key, String(value));
    });
    const cacheKey = url.toString();
    if (vehicleMenuCache.has(cacheKey)) return vehicleMenuCache.get(cacheKey);

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Vehicle lookup returned ${response.status}.`);
    const payload = await response.json();
    const menu = payload && payload.menuItem;
    const items = Array.isArray(menu) ? menu : menu && typeof menu === "object" ? [menu] : [];
    if (payload !== null && !Array.isArray(menu) && (!menu || typeof menu !== "object")) {
      throw new Error("Vehicle lookup returned an unexpected response.");
    }
    const normalized = items
      .filter((item) => item && item.value !== undefined && item.text !== undefined)
      .map((item) => ({ text: String(item.text), value: String(item.value) }));
    vehicleMenuCache.set(cacheKey, normalized);
    return normalized;
  }

  async function loadVehicleYears() {
    const yearSelect = $("#vehicle-year");
    yearSelect.disabled = true;
    yearSelect.replaceChildren(new Option("Loading model years…", ""));
    setVehicleDataStatus("Loading available EPA vehicle records.");
    try {
      const items = await fetchVehicleMenu("menu/year", {});
      const years = items
        .filter((item) => Number(item.value) >= MIN_VEHICLE_YEAR)
        .sort((a, b) => Number(b.value) - Number(a.value));
      if (!years.length) throw new Error("No supported model years were returned.");
      setVehicleMenu(yearSelect, years, "Select model year");
      $("#retry-vehicle-lookup").hidden = true;
      setVehicleDataStatus("Sample vehicle values shown. Select an exact model to load its EPA combined fuel economy.");
      await restoreVehicleControls();
    } catch (error) {
      yearSelect.replaceChildren(new Option("Vehicle lookup unavailable", ""));
      setVehicleDataStatus(`Vehicle lookup failed: ${error.message} Enter fuel economy manually or retry.`, true);
    }
  }

  function clearSelectedVehicle() {
    state.vehicle.name = "";
    state.vehicle.fuelEconomyMpg = null;
    state.vehicle.tankGallons = null;
    state.vehicle.currentGallons = null;
    state.vehicle.reserveGallons = null;
    state.vehicle.epaSelection = null;
    state.budget.fuelPricePerGallon = null;
    syncFormFromState();
    updateAllComputed();
    markDirty("Vehicle changed. Select its exact engine option, then enter tank capacity, current fuel, trip reserve, and fuel price.");
  }

  function resetVehicleMenu(select, placeholder) {
    select.replaceChildren(new Option(placeholder, ""));
    select.disabled = true;
  }

  async function handleVehicleSelectorChange(select) {
    const version = ++vehicleLookupVersion;
    clearSelectedVehicle();

    if (select.id === "vehicle-year") {
      resetVehicleMenu($("#vehicle-make"), "Loading makes…");
      resetVehicleMenu($("#vehicle-model"), "Select make first");
      resetVehicleMenu($("#vehicle-option"), "Select model first");
      if (!select.value) return;
      setVehicleDataStatus("Loading makes for the selected year.");
      try {
        const items = await fetchVehicleMenu("menu/make", { year: select.value });
        if (version !== vehicleLookupVersion) return;
        setVehicleMenu($("#vehicle-make"), items, items.length ? "Select make" : "No makes available");
        setVehicleDataStatus(items.length ? "Choose the vehicle make." : "No makes are available for this model year.");
      } catch (error) {
        if (version === vehicleLookupVersion) setVehicleDataStatus(`Vehicle lookup failed: ${error.message} Retry or enter fuel economy manually.`, true);
      }
      return;
    }

    if (select.id === "vehicle-make") {
      resetVehicleMenu($("#vehicle-model"), "Loading models…");
      resetVehicleMenu($("#vehicle-option"), "Select model first");
      if (!select.value) return;
      setVehicleDataStatus("Loading models for the selected make.");
      try {
        const items = await fetchVehicleMenu("menu/model", {
          year: $("#vehicle-year").value,
          make: select.value
        });
        if (version !== vehicleLookupVersion) return;
        setVehicleMenu($("#vehicle-model"), items, items.length ? "Select model" : "No models available");
        setVehicleDataStatus(items.length ? "Choose the vehicle model." : "No models are available for this make and year.");
      } catch (error) {
        if (version === vehicleLookupVersion) setVehicleDataStatus(`Vehicle lookup failed: ${error.message} Retry or enter fuel economy manually.`, true);
      }
      return;
    }

    if (select.id === "vehicle-model") {
      resetVehicleMenu($("#vehicle-option"), "Loading engine options…");
      if (!select.value) return;
      setVehicleDataStatus("Loading EPA engine and transmission options.");
      try {
        const items = await fetchVehicleMenu("menu/options", {
          year: $("#vehicle-year").value,
          make: $("#vehicle-make").value,
          model: select.value
        });
        if (version !== vehicleLookupVersion) return;
        setVehicleMenu($("#vehicle-option"), items, items.length ? "Select engine option" : "No EPA options available");
        setVehicleDataStatus(items.length ? "Choose the engine and transmission that match your vehicle." : "No EPA record matches this model. Enter fuel economy manually.");
      } catch (error) {
        if (version === vehicleLookupVersion) setVehicleDataStatus(`Vehicle lookup failed: ${error.message} Retry or enter fuel economy manually.`, true);
      }
      return;
    }

    if (select.id === "vehicle-option" && select.value) {
      setVehicleDataStatus("Loading EPA fuel-economy details.");
      try {
        const response = await fetch(`${EPA_VEHICLE_API}/${encodeURIComponent(select.value)}?format=json`, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) throw new Error(`Vehicle details returned ${response.status}.`);
        const vehicle = await response.json();
        if (version !== vehicleLookupVersion) return;
        if (!vehicle ||
            String(vehicle.id) !== select.value ||
            String(vehicle.year) !== $("#vehicle-year").value ||
            String(vehicle.make) !== $("#vehicle-make").value ||
            String(vehicle.model) !== $("#vehicle-model").value) {
          throw new Error("The selected EPA vehicle record did not match the chosen year, make, and model.");
        }
        const fuelType = String(vehicle.fuelType1 || vehicle.fuelType || "").trim();
        const mpg = Number(vehicle.comb08);
        if (/electricity|hydrogen/i.test(fuelType) || !Number.isFinite(mpg) || mpg <= 0) {
          setVehicleMenu(select, Array.from(select.options).slice(1).map((option) => ({
            text: option.text,
            value: option.value
          })), "Select engine option");
          setVehicleDataStatus("This EPA record is not a supported fuel-based vehicle. Choose another option or enter fuel economy manually.");
          return;
        }
        const selection = {
          id: String(vehicle.id),
          year: String(vehicle.year),
          make: String(vehicle.make),
          model: String(vehicle.model),
          option: select.selectedOptions[0].text,
          fuelType,
          combinedMpg: mpg,
          source: "FuelEconomy.gov",
          retrievedAt: new Date().toISOString(),
          fuelEconomyEdited: false
        };
        state.vehicle.name = `${selection.year} ${selection.make} ${selection.model} — ${selection.option}`;
        state.vehicle.fuelEconomyMpg = mpg;
        state.vehicle.tankGallons = null;
        state.vehicle.currentGallons = null;
        state.vehicle.epaSelection = selection;
        syncFormFromState();
        updateAllComputed();
        markDirty();
        setVehicleDataStatus(`${selection.year} ${selection.make} ${selection.model} — ${selection.option} selected (${fuelType || "fuel type not listed"}). EPA combined fuel economy: ${formatNumber(displayEconomy(mpg), 1)} ${displayEconomyUnit()}; confirm tank capacity, current fuel, trip reserve, and fuel price.`);
      } catch (error) {
        if (version === vehicleLookupVersion) setVehicleDataStatus(`Could not load EPA details: ${error.message} Enter fuel economy manually or retry.`, true);
      }
    }
  }

  async function restoreVehicleControls() {
    const selection = state.vehicle.epaSelection;
    if (!selection || !$("#vehicle-year").options.length || $("#vehicle-year").disabled) return;
    const version = ++vehicleLookupVersion;
    try {
      const year = String(selection.year);
      $("#vehicle-year").value = year;
      const makes = await fetchVehicleMenu("menu/make", { year });
      if (version !== vehicleLookupVersion) return;
      setVehicleMenu($("#vehicle-make"), makes, "Select make");
      $("#vehicle-make").value = selection.make;
      if (!$("#vehicle-make").value) throw new Error("The saved make is no longer available.");
      const models = await fetchVehicleMenu("menu/model", { year, make: selection.make });
      if (version !== vehicleLookupVersion) return;
      setVehicleMenu($("#vehicle-model"), models, "Select model");
      $("#vehicle-model").value = selection.model;
      if (!$("#vehicle-model").value) throw new Error("The saved model is no longer available.");
      const options = await fetchVehicleMenu("menu/options", {
        year,
        make: selection.make,
        model: selection.model
      });
      if (version !== vehicleLookupVersion) return;
      setVehicleMenu($("#vehicle-option"), options, "Select engine option");
      $("#vehicle-option").value = selection.id;
      if (!$("#vehicle-option").value) {
        setVehicleDataStatus("This saved EPA vehicle option is no longer available. Choose a new option or enter fuel economy manually.", true);
        return;
      }
      const edited = selection.fuelEconomyEdited ? " Fuel economy has been manually edited." : "";
      setVehicleDataStatus(`${selection.year} ${selection.make} ${selection.model} selected from FuelEconomy.gov.${edited}`);
    } catch (error) {
      setVehicleDataStatus(`Saved vehicle selection could not be restored: ${error.message}`, true);
    }
  }

  function syncFormFromState() {
    $("#trip-name").value = state.name || "";
    $("#origin-name").value = state.origin.name || "";
    $("#destination-name").value = state.destination.name || "";
    $("#departure-time").value = state.departureTime || "";
    $("#route-preference").value = state.routePreference || "fastest";
    $("#max-driving").value = state.maxDrivingHours === null ? "" : String(state.maxDrivingHours || 2);
    $("#minimum-break").value = String(state.minimumBreakMinutes || 15);
    $("#minimum-break").disabled = state.maxDrivingHours == null;
    $("#unit-system").value = state.units || "us";
    $("#fuel-economy").value = Number.isFinite(state.vehicle.fuelEconomyMpg)
      ? formatNumber(displayEconomy(state.vehicle.fuelEconomyMpg), 1)
      : "";
    $("#tank-capacity").value = Number.isFinite(state.vehicle.tankGallons)
      ? formatNumber(displayFuel(state.vehicle.tankGallons), 1)
      : "";
    $("#current-fuel").value = Number.isFinite(state.vehicle.currentGallons)
      ? formatNumber(displayFuel(state.vehicle.currentGallons), 1)
      : "";
    $("#fuel-reserve").value = Number.isFinite(state.vehicle.reserveGallons)
      ? formatNumber(displayFuel(state.vehicle.reserveGallons), 1)
      : "";
    $("#fuel-price").value = state.budget.fuelPricePerGallon === null
      ? ""
      : formatNumber(displayPrice(state.budget.fuelPricePerGallon), 2);
    $("#travelers").value = String(state.budget.travelers);
    $("#food-cost").value = String(state.budget.foodCost);
    $("#lodging-cost").value = String(state.budget.lodgingCost);
    $("#toll-cost").value = String(state.budget.tollCost);
    $("#misc-cost").value = String(state.budget.miscellaneousCost);
    updateUnitLabels();
    const distanceUnit = state.units === "metric" ? "km" : "mi";
    $("#manual-distance-label").firstChild.textContent = `Distance (${distanceUnit})`;
    $("#manual-distance").value = formatNumber(state.units === "metric" ? state.route.distanceMiles * KILOMETERS_PER_MILE : state.route.distanceMiles, 1);
    $("#manual-duration").value = formatNumber(state.route.durationSeconds / 3600, 2);
  }

  function updateUnitLabels() {
    const fuelUnit = displayFuelUnit();
    $("#economy-label").firstChild.textContent = `Fuel economy (${displayEconomyUnit()})`;
    $("#tank-label").firstChild.textContent = `Tank capacity (${fuelUnit})`;
    $("#current-fuel-label").firstChild.textContent = `Fuel now (${fuelUnit})`;
    $("#reserve-label").firstChild.textContent = `Trip reserve (${fuelUnit})`;
    $("#fuel-price-label").firstChild.textContent = `Estimated fuel price ($/${state.units === "metric" ? "L" : "gal"})`;
    $("#fuel-economy").setAttribute("aria-label", `Fuel economy in ${displayEconomyUnit()}`);
    $("#tank-capacity").setAttribute("aria-label", `Tank capacity in ${fuelUnit}`);
    $("#fuel-economy").min = state.units === "metric" ? "2.35" : "1";
    $("#fuel-economy").max = state.units === "metric" ? "235.2" : "100";
    ["#tank-capacity", "#current-fuel", "#fuel-reserve"].forEach((selector) => {
      $(selector).max = state.units === "metric" ? "757" : "200";
    });
    Array.from($("#place-radius").options).forEach((option) => {
      option.textContent = `Within ${formatDistance(Number(option.value))}`;
    });
  }

  function renderAll() {
    syncFormFromState();
    renderStops();
    renderPacking();
    renderSavedTrips();
    renderAlternativeRoutes();
    renderPlacesList();
    updateAllComputed();
  }

  function updateStateFromInput(input) {
    const id = input.id;
    if (id === "trip-name") state.name = input.value.slice(0, 80);
    if (id === "origin-name") {
      if (state.origin.name !== input.value) {
        state.origin.name = input.value;
        state.origin.address = input.value;
        state.origin.lat = null;
        state.origin.lon = null;
        state.origin.geocodeStatus = "unavailable";
        invalidateRoute();
      }
    }
    if (id === "destination-name") {
      if (state.destination.name !== input.value) {
        state.destination.name = input.value;
        state.destination.address = input.value;
        state.destination.lat = null;
        state.destination.lon = null;
        state.destination.geocodeStatus = "unavailable";
        invalidateRoute();
      }
    }
    if (id === "departure-time") state.departureTime = input.value;
    if (id === "route-preference") state.routePreference = input.value;
    if (id === "max-driving") {
      state.maxDrivingHours = input.value === "" ? null : Number(input.value);
      $("#minimum-break").disabled = state.maxDrivingHours == null;
    }
    if (id === "minimum-break") state.minimumBreakMinutes = Number(input.value) || 15;
    if (id === "fuel-economy") {
      state.vehicle.fuelEconomyMpg = readFuelEconomy();
      if (state.vehicle.epaSelection) {
        state.vehicle.epaSelection.fuelEconomyEdited = true;
        setVehicleDataStatus("EPA vehicle selected; fuel economy has been manually edited.");
      } else {
        setVehicleDataStatus("Fuel economy is manually entered; no EPA vehicle record is selected.");
      }
    }
    if (id === "tank-capacity") state.vehicle.tankGallons = readFuelVolume(input);
    if (id === "current-fuel") state.vehicle.currentGallons = readFuelVolume(input);
    if (id === "fuel-reserve") state.vehicle.reserveGallons = readFuelVolume(input);
    if (id === "fuel-price") {
      if (input.value.trim() === "") {
        state.budget.fuelPricePerGallon = null;
      } else {
        const price = valueNumber(input, displayPrice(state.budget.fuelPricePerGallon || 0));
        state.budget.fuelPricePerGallon = state.units === "metric" ? price * LITERS_PER_GALLON : price;
      }
    }
    if (id === "travelers") state.budget.travelers = valueNumber(input, state.budget.travelers);
    if (id === "food-cost") state.budget.foodCost = input.value.trim() === "" ? 0 : valueNumber(input, state.budget.foodCost);
    if (id === "lodging-cost") state.budget.lodgingCost = input.value.trim() === "" ? 0 : valueNumber(input, state.budget.lodgingCost);
    if (id === "toll-cost") state.budget.tollCost = input.value.trim() === "" ? 0 : valueNumber(input, state.budget.tollCost);
    if (id === "misc-cost") state.budget.miscellaneousCost = input.value.trim() === "" ? 0 : valueNumber(input, state.budget.miscellaneousCost);

    const stopId = input.dataset.stopId || input.closest("[data-stop-id]")?.dataset.stopId;
    const field = input.dataset.stopField;
    if (stopId && field) {
      const stop = state.stops.find((item) => item.id === stopId);
      if (stop) {
        if (field === "name") {
          if (stop.name !== input.value) {
            stop.name = input.value;
            stop.address = input.value;
            stop.lat = null;
            stop.lon = null;
            stop.geocodeStatus = "unavailable";
            invalidateRoute();
          }
        } else if (field === "type") {
          stop.type = input.value;
        } else if (field === "durationUnit") {
          stop.durationUnit = input.value === "hours" ? "hours" : "minutes";
        } else if (field === "durationValue") {
          if (input.value.trim() !== "" && Number.isFinite(Number(input.value)) && Number(input.value) >= 0) {
            stop.durationMinutes = Number(input.value) * (stop.durationUnit === "hours" ? 60 : 1);
          }
        } else if (field === "fuelAdded") {
          const value = Math.max(0, valueNumber(input, displayFuel(stop.fuelAddedGallons || 0)));
          stop.fuelAddedGallons = state.units === "metric" ? value / LITERS_PER_GALLON : value;
        }
      }
    }
    markDirty();
    updateAllComputed();
  }

  function invalidateRoute() {
    state.route.status = "stale";
    state.route.provider = "Route changed — recalculate";
    state.route.geometry = [];
    state.route.legs = [];
    routeAlternatives = [];
    clearNearbyPlaces("Route changed. Recalculate it before searching for places.");
  }

  function clearValidation() {
    $$('[aria-invalid="true"]').forEach((input) => input.removeAttribute("aria-invalid"));
  }

  function validateTrip() {
    clearValidation();
    const failures = [];
    const required = [
      [$("#origin-name"), "Enter a starting point."],
      [$("#destination-name"), "Enter a destination."],
      [$("#departure-time"), "Choose a departure date and time."]
    ];
    required.forEach(([input, message]) => {
      if (!input.value.trim()) {
        input.setAttribute("aria-invalid", "true");
        failures.push(message);
      }
    });

    const mpg = readFuelEconomy();
    const tank = readFuelVolume($("#tank-capacity"));
    const current = readFuelVolume($("#current-fuel"));
    const reserve = readFuelVolume($("#fuel-reserve"));
    if (!Number.isFinite(mpg) || mpg <= 0 || mpg > 100) {
      $("#fuel-economy").setAttribute("aria-invalid", "true");
      failures.push(`Fuel economy must be greater than 0 and no more than 100 ${displayEconomyUnit()}.`);
    }
    if (!Number.isFinite(tank) || tank <= 0 || tank > (state.units === "metric" ? 757 : 200)) {
      $("#tank-capacity").setAttribute("aria-invalid", "true");
      failures.push(`Tank capacity must be positive and no more than ${state.units === "metric" ? "757 L" : "200 gal"}.`);
    }
    if (!Number.isFinite(current) || current < 0 || current > tank) {
      $("#current-fuel").setAttribute("aria-invalid", "true");
      failures.push("Current fuel must be between zero and tank capacity.");
    }
    if (!Number.isFinite(reserve) || reserve < 0 || reserve > tank) {
      $("#fuel-reserve").setAttribute("aria-invalid", "true");
      failures.push("Reserve must be between zero and tank capacity.");
    }
    if (!Number.isInteger(Number($("#travelers").value)) || state.budget.travelers < 1 || state.budget.travelers > 100) {
      $("#travelers").setAttribute("aria-invalid", "true");
      failures.push("Travelers must be a whole number from 1 to 100.");
    }
    const costInputs = ["#fuel-price", "#food-cost", "#lodging-cost", "#toll-cost", "#misc-cost"];
    costInputs.forEach((selector) => {
      const input = $(selector);
      if (input.value.trim() !== "" && (!Number.isFinite(Number(input.value)) || Number(input.value) < 0)) {
        input.setAttribute("aria-invalid", "true");
        failures.push("Costs and fuel price must be non-negative numbers.");
      }
    });
    state.stops.forEach((stop) => {
      if (!stop.name.trim() || !Number.isFinite(Number(stop.durationMinutes)) || Number(stop.durationMinutes) < 0 || Number(stop.durationMinutes) > 10080) {
        failures.push("Each stop needs a location and a duration from 0 to 10,080 minutes.");
      }
    });
    return failures;
  }

  function updateManualDistanceLabel() {
    const unit = state.units === "metric" ? "km" : "mi";
    $("#manual-distance-label").firstChild.textContent = `Distance (${unit})`;
  }

  function updateUnits(newUnits) {
    if (newUnits === state.units) return;
    const previous = state.units;
    state.units = newUnits;
    if (previous !== newUnits) {
      markDirty("Units changed. Values are converted for display; your trip data is unchanged.");
      syncFormFromState();
      renderStops();
      updateAllComputed();
    }
  }

  function locationDialog(locations, query) {
    return new Promise((resolve) => {
      const dialog = $("#location-dialog");
      const list = $("#location-options");
      list.replaceChildren();
      $("#location-dialog-prompt").textContent = `More than one place matches “${query}”. Choose the location you mean.`;
      chosenLocationIndex = -1;
      chooseLocationResolve = resolve;
      locations.forEach((location, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "location-option";
        button.dataset.locationIndex = String(index);
        const title = document.createElement("strong");
        title.textContent = location.name;
        const detail = document.createElement("span");
        detail.textContent = location.address;
        button.dataset.lat = String(location.lat);
        button.dataset.lon = String(location.lon);
        button.append(title, detail);
        button.addEventListener("click", () => {
          chosenLocationIndex = index;
          $$(".location-option").forEach((option) => option.classList.toggle("selected", option === button));
          $("#confirm-location").disabled = false;
        });
        list.append(button);
      });
      $("#confirm-location").disabled = true;
      dialog.showModal();
    });
  }

  function closeLocationDialog(value) {
    const dialog = $("#location-dialog");
    if (dialog.open) dialog.close();
    if (chooseLocationResolve) {
      chooseLocationResolve(value);
      chooseLocationResolve = null;
    }
  }

  async function geocodeLocation(location) {
    if (!location.name || !location.name.trim()) throw new Error("Enter a location before calculating the route.");
    const now = Date.now();
    const wait = Math.max(0, 1100 - (now - lastGeocodeAt));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastGeocodeAt = Date.now();
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("q", location.name);
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Location search returned ${response.status}.`);
    const results = await response.json();
    if (!Array.isArray(results) || results.length === 0) throw new Error(`No match found for “${location.name}”.`);
    const mapped = results.map((item) => ({
      name: (item.name || item.display_name.split(",")[0] || location.name).trim(),
      address: item.display_name,
      lat: Number(item.lat),
      lon: Number(item.lon),
      geocodeStatus: "live"
    }));
    const selected = mapped.length > 1 ? await locationDialog(mapped, location.name) : mapped[0];
    if (!selected) throw new Error("Location selection canceled.");
    Object.assign(location, selected);
    return location;
  }

  async function ensureLocation(location) {
    if (hasCoordinates(location) && location.geocodeStatus !== "unavailable") return location;
    return geocodeLocation(location);
  }

  function setLoading(button, loading, text) {
    button.disabled = loading;
    if (loading) {
      button.dataset.originalText = button.innerHTML;
      button.textContent = text;
    } else if (button.dataset.originalText) {
      button.innerHTML = button.dataset.originalText;
      delete button.dataset.originalText;
    }
  }

  async function calculateRoute() {
    const button = $("#calculate-route");
    const failures = validateTrip();
    if (failures.length) {
      showAlert(failures[0], "error");
      const firstInvalid = $('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }
    if (state.origin.name.trim().toLowerCase() === state.destination.name.trim().toLowerCase()) {
      state.destination.lat = state.origin.lat;
      state.destination.lon = state.origin.lon;
    }
    setLoading(button, true, "Finding route…");
    clearAlert();
    try {
      await ensureLocation(state.origin);
      await ensureLocation(state.destination);
      for (const stop of state.stops) {
        await ensureLocation(stop);
      }
      const route = await requestDirections();
      if (!route || !route.routes || !route.routes.length) throw new Error("The routing service did not return a route.");
      routeAlternatives = route.routes.slice(0, 3).map((item) => convertOsrmRoute(item));
      applyRouteAlternative(0);
      state.route.status = "live";
      state.route.provider = "OSRM demo routing";
      state.route.retrievedAt = new Date().toISOString();
      state.routePreference = "fastest";
      dirty = true;
      renderAll();
      showAlert("Route calculated. Verify directions with a navigation service before driving.", "info");
    } catch (error) {
      const message = error && error.message ? error.message : "The route could not be calculated.";
      showAlert(`${message} You can enter a manual distance and duration below.`, "error");
      state.route.status = "unavailable";
      state.route.provider = "OSRM / Nominatim";
      state.route.geometry = [];
      clearNearbyPlaces("Route unavailable. Search again after calculating a route.");
      renderRouteSummary();
      renderMap(true);
    } finally {
      setLoading(button, false);
    }
  }

  async function requestDirections() {
    const points = [state.origin, ...state.stops, state.destination];
    const coordinates = points.map((point) => `${point.lon},${point.lat}`).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&alternatives=true&steps=false`;
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Routing service returned ${response.status}.`);
    return response.json();
  }

  function convertOsrmRoute(osrmRoute) {
    return {
      distanceMiles: osrmRoute.distance * MILES_PER_KILOMETER / 1000,
      durationSeconds: osrmRoute.duration,
      geometry: (osrmRoute.geometry?.coordinates || []).map(([lon, lat]) => [lat, lon]),
      legs: (osrmRoute.legs || []).map((leg) => ({
        distanceMiles: leg.distance * MILES_PER_KILOMETER / 1000,
        durationSeconds: leg.duration
      }))
    };
  }

  function applyRouteAlternative(index) {
    const route = routeAlternatives[index];
    if (!route) return;
    clearNearbyPlaces("Route updated. Search again to find places near this route.");
    state.route.distanceMiles = route.distanceMiles;
    state.route.durationSeconds = route.durationSeconds;
    state.route.geometry = route.geometry;
    state.route.legs = route.legs;
    state.route.alternatives = routeAlternatives.map(({ distanceMiles, durationSeconds }) => ({ distanceMiles, durationSeconds }));
    state.route.alternativeIndex = index;
    renderAll();
  }

  function selectAlternative(index) {
    applyRouteAlternative(index);
    state.route.status = "live";
    state.route.retrievedAt = new Date().toISOString();
    dirty = true;
    showAlert(`Route option ${index + 1} selected. Dependent estimates were updated.`, "info");
  }

  function useManualRoute() {
    const failures = validateTrip();
    if (failures.length) {
      showAlert(failures[0], "error");
      return;
    }
    const rawDistance = Number($("#manual-distance").value);
    const hours = Number($("#manual-duration").value);
    if (!Number.isFinite(rawDistance) || rawDistance < 0 || !Number.isFinite(hours) || hours < 0) {
      showAlert("Enter a non-negative distance and driving time.", "error");
      return;
    }
    const miles = state.units === "metric" ? rawDistance * MILES_PER_KILOMETER : rawDistance;
    state.route.distanceMiles = miles;
    state.route.durationSeconds = hours * 3600;
    state.route.status = "manual";
    state.route.provider = "Manual entry";
    state.route.retrievedAt = null;
    state.route.geometry = [];
    state.route.alternatives = [];
    state.route.legs = [];
    state.route.legs = routeLegs().map((leg) => ({ ...leg }));
    routeAlternatives = [];
    clearNearbyPlaces("Manual route estimate applied. Search again to find places along this estimated corridor.");
    dirty = true;
    renderAll();
    showAlert("Manual route estimate applied. Distance and time are estimates, not live directions.", "info");
  }

  function makeMarkerIcon(kind, number) {
    return L.divIcon({
      className: "",
      html: `<div class="map-pin ${kind}"><span>${escapeHTML(String(number))}</span></div>`,
      iconSize: kind === "stop" ? [21, 21] : [25, 25],
      iconAnchor: kind === "stop" ? [10, 20] : [12, 24]
    });
  }

  function initMap() {
    const mapElement = $("#map");
    if (!window.L) {
      renderSchematicMap();
      return;
    }
    map = L.map(mapElement, { zoomControl: false, scrollWheelZoom: false, attributionControl: true });
    L.control.zoom({ position: "topright" }).addTo(map);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: 'Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, and the GIS User Community | <a href="https://goto.arcgisonline.com/maps/World_Street_Map">Esri World Street Map terms</a>',
      crossOrigin: true
    }).addTo(map);
    mapLayers = L.layerGroup().addTo(map);
    placeLayers = L.layerGroup().addTo(map);
    detourLayers = L.layerGroup().addTo(map);
    map.setView([36.05, -120.55], 6);
    map.on("focus", () => map.scrollWheelZoom.enable());
    map.on("blur", () => map.scrollWheelZoom.disable());
    setTimeout(() => map.invalidateSize(), 100);
    renderMap(true);
  }

  function renderMap(fit) {
    if (!window.L || !map || !mapLayers) {
      renderSchematicMap();
      return;
    }
    mapLayers.clearLayers();
    placeLayers.clearLayers();
    detourLayers.clearLayers();
    const points = [state.origin, ...state.stops, state.destination];
    const routeCoords = Array.isArray(state.route.geometry) && state.route.geometry.length > 1
      ? state.route.geometry
      : [];
    if (routeCoords.length > 1) {
      L.polyline(routeCoords, { color: "#3d7552", weight: 5, opacity: 0.88, lineCap: "round" }).addTo(mapLayers);
      L.polyline(routeCoords, { color: "#fffefa", weight: 1.5, opacity: 0.8, dashArray: "2 8" }).addTo(mapLayers);
    }
    points.forEach((point, index) => {
      if (!hasCoordinates(point)) return;
      const kind = index === 0 ? "start" : index === points.length - 1 ? "end" : "stop";
      const marker = L.marker([point.lat, point.lon], { icon: makeMarkerIcon(kind, kind === "stop" ? index : kind === "start" ? "A" : "B") });
      const tooltip = document.createElement("span");
      tooltip.textContent = point.name || "Trip location";
      marker.bindTooltip(tooltip, { direction: "top", offset: [0, -14] });
      marker.addTo(mapLayers);
    });
    visibleNearbyPlaces().forEach((place) => {
      const marker = L.circleMarker([place.lat, place.lon], {
        radius: 6,
        color: "#fff",
        weight: 2,
        fillColor: place.category === "businesses" ? "#b97145" : "#477b54",
        fillOpacity: 1
      });
      marker._wayfarerPlaceId = place.id;
      marker.bindPopup(createPlacePopup(place), { maxWidth: 250 });
      marker.on("click", () => {
        inspectNearbyPlace(place, marker);
      });
      marker.addTo(placeLayers);
    });
    if (selectedDetour?.geometry?.length > 1) {
      L.polyline(selectedDetour.geometry, {
        color: "#765ca5",
        weight: 4,
        opacity: 0.9,
        lineCap: "round",
        className: "place-detour-line"
      }).addTo(detourLayers);
    }
    const valid = points.filter(hasCoordinates).map((point) => [Number(point.lat), Number(point.lon)]);
    const fitCoords = routeCoords.length > 1 ? routeCoords : valid;
    if (fitCoords.length > 1 && (fit || !map._wayfarerFitted)) {
      map.fitBounds(L.latLngBounds(fitCoords), { padding: [35, 35], maxZoom: 9 });
      map._wayfarerFitted = true;
    }
    setTimeout(() => map.invalidateSize(), 0);
  }

  function getRoutePolyline() {
    if (state.route.status === "stale" || state.route.status === "unavailable") {
      throw new Error("Recalculate the route before searching for places.");
    }
    if (Array.isArray(state.route.geometry) && state.route.geometry.length > 1) {
      const geometry = state.route.geometry.filter((point) => Array.isArray(point) &&
        Number.isFinite(point[0]) && Number.isFinite(point[1]));
      if (geometry.length > 1) return geometry;
    }
    const points = [state.origin, ...state.stops, state.destination];
    if (!points.every(hasCoordinates)) {
      throw new Error("Calculate a route with valid locations before searching for nearby places.");
    }
    return points.map((point) => [Number(point.lat), Number(point.lon)]);
  }

  function sampleRoutePolyline(routePoints, spacingMiles) {
    const totalMiles = routePoints.slice(1).reduce((sum, point, index) => {
      return sum + haversineMiles(
        { lat: routePoints[index][0], lon: routePoints[index][1] },
        { lat: point[0], lon: point[1] }
      );
    }, 0);
    const spacing = Math.max(spacingMiles, totalMiles / 120, 0.25);
    const sampled = [routePoints[0]];
    let distanceAlong = 0;
    let nextSample = spacing;
    for (let index = 1; index < routePoints.length; index += 1) {
      const start = routePoints[index - 1];
      const end = routePoints[index];
      const segmentMiles = haversineMiles(
        { lat: start[0], lon: start[1] },
        { lat: end[0], lon: end[1] }
      );
      while (segmentMiles > 0 && nextSample <= distanceAlong + segmentMiles) {
        const ratio = (nextSample - distanceAlong) / segmentMiles;
        sampled.push([
          start[0] + (end[0] - start[0]) * ratio,
          start[1] + (end[1] - start[1]) * ratio
        ]);
        nextSample += spacing;
      }
      distanceAlong += segmentMiles;
    }
    const last = routePoints[routePoints.length - 1];
    if (sampled[sampled.length - 1] !== last) sampled.push(last);
    return sampled;
  }

  function getPlaceSearchTerms(searchText) {
    const normalized = searchText.toLocaleLowerCase();
    return normalized === "maverick" ? ["maverick", "maverik"] : [normalized];
  }

  function buildOverpassQuery(routeSamples, radiusMeters, category, searchText) {
    const coordinates = routeSamples.map(([lat, lon]) => `,${lat.toFixed(5)},${lon.toFixed(5)}`).join("");
    let filters;
    if (searchText) {
      const escapedQueries = getPlaceSearchTerms(searchText).map((term) => {
        const escapedRegex = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return escapedRegex.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      });
      filters = ["name", "brand", "operator"].map((key) => `[${key}~"(${escapedQueries.join("|")})",i]`);
    } else {
      filters = PLACE_CATEGORIES[category].filters;
    }
    if (!filters.length) throw new Error("Choose a place category or enter a name to search.");
    const clauses = filters.map((filter) => `  nwr(around:${radiusMeters}${coordinates})${filter};`);
    return `[out:json][timeout:25];\n(\n${clauses.join("\n")}\n);\nout center tags;`;
  }

  function renderGeoapifyKeyStatus(message, isError = false) {
    const status = $("#geoapify-key-status");
    if (status) {
      status.textContent = message;
      status.classList.toggle("error", isError);
    }
    const clearButton = $("#clear-geoapify-key");
    if (clearButton) clearButton.disabled = !geoapifyApiKey;
    const provider = $("#place-provider");
    if (provider) {
      provider.textContent = geoapifyApiKey
        ? "Geoapify → OpenStreetMap → Photon"
        : "OpenStreetMap → Photon (Geoapify optional)";
    }
  }

  function initializeGeoapifyKeySettings() {
    try {
      geoapifyApiKey = localStorage.getItem(GEOAPIFY_API_KEY_STORAGE) || "";
      $("#geoapify-api-key").value = geoapifyApiKey;
      renderGeoapifyKeyStatus(geoapifyApiKey
        ? "Key saved in this browser. Searches will try Geoapify first."
        : "No key saved. Searches will use the public fallback services.");
    } catch (error) {
      geoapifyApiKey = "";
      renderGeoapifyKeyStatus(`Geoapify key could not be read from this browser: ${error.message}`, true);
    }
  }

  function saveGeoapifyApiKey() {
    const key = $("#geoapify-api-key").value.trim();
    if (!key) {
      renderGeoapifyKeyStatus("Enter a Geoapify API key before saving it.", true);
      return;
    }
    try {
      localStorage.setItem(GEOAPIFY_API_KEY_STORAGE, key);
      geoapifyApiKey = key;
      renderGeoapifyKeyStatus("Key saved in this browser. Restrict it to this app's origin in Geoapify.");
    } catch (error) {
      renderGeoapifyKeyStatus(`Geoapify key could not be saved in this browser: ${error.message}`, true);
    }
  }

  function clearGeoapifyApiKey() {
    try {
      localStorage.removeItem(GEOAPIFY_API_KEY_STORAGE);
      geoapifyApiKey = "";
      $("#geoapify-api-key").value = "";
      renderGeoapifyKeyStatus("Geoapify key removed. Searches will use the public fallback services.");
    } catch (error) {
      renderGeoapifyKeyStatus(`Geoapify key could not be removed from this browser: ${error.message}`, true);
    }
  }

  async function fetchGeoapifyPlaces(searchText, routeSamples, radiusMiles, category) {
    const categories = searchText
      ? GEOAPIFY_NAMED_SEARCH_CATEGORIES
      : GEOAPIFY_CATEGORIES[category] || [];
    if (!geoapifyApiKey || !categories.length || routeSamples.length < 2) return [];

    const terms = searchText ? getPlaceSearchTerms(searchText) : [""];
    const geometry = {
      type: "LineString",
      coordinates: routeSamples.map(([lat, lon]) => [lon, lat])
    };
    const requests = terms.map(async (term) => {
      const requestBody = {
        categories,
        filter: {
          type: "polyline",
          geometry,
          buffer: Math.round(radiusMiles * 1609.344)
        },
        limit: 500,
        lang: "en"
      };
      if (term) requestBody.name = term;
      const response = await fetch(GEOAPIFY_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-API-Key": geoapifyApiKey
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(15000)
      });
      const body = await response.text();
      let result = null;
      try {
        result = JSON.parse(body);
      } catch {
        if (response.ok) throw new Error("returned malformed JSON.");
      }
      if (!response.ok) {
        const detail = String(result?.message || result?.error || body.replace(/<[^>]*>/g, " "))
          .replace(/\s+/g, " ").trim().slice(0, 180);
        throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
      }
      if (!result || !Array.isArray(result.features)) {
        throw new Error("returned incomplete place data.");
      }
      return result.features;
    });
    const outcomes = await Promise.allSettled(requests);
    const features = [];
    const failures = [];
    outcomes.forEach((outcome) => {
      if (outcome.status === "fulfilled") features.push(...outcome.value);
      else failures.push(outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason));
    });
    if (!features.length && failures.length) throw new Error(failures.join(" | "));
    return features;
  }

  function parseGeoapifyPlaces(features, category, routePoints, radiusMiles, searchText) {
    const elements = features.map((feature, index) => {
      const properties = feature?.properties || {};
      const coordinates = feature?.geometry?.coordinates || [];
      const lat = Number(coordinates[1]);
      const lon = Number(coordinates[0]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

      const raw = properties.datasource?.raw || {};
      const categories = Array.isArray(properties.categories)
        ? properties.categories.filter((value) => typeof value === "string")
        : [];
      const tags = {};
      const setTag = (key, value) => {
        if (typeof value === "string" && value.trim()) tags[key] = value.trim();
      };
      setTag("name", properties.name);
      setTag("brand", properties.brand || raw.brand);
      setTag("operator", properties.operator || raw.operator);
      setTag("addr:housenumber", properties.housenumber);
      setTag("addr:street", properties.street);
      setTag("addr:city", properties.city);
      setTag("addr:state", properties.state);

      if (categories.includes("service.vehicle.fuel")) tags.amenity = "fuel";
      else if (categories.some((value) => value.startsWith("catering.fast_food"))) tags.amenity = "fast_food";
      else if (categories.some((value) => value.startsWith("catering.restaurant"))) tags.amenity = "restaurant";
      else if (categories.some((value) => value.startsWith("catering.cafe"))) tags.amenity = "cafe";
      else if (categories.some((value) => value === "accommodation" || value.startsWith("accommodation."))) {
        const accommodation = categories.find((value) =>
          value === "accommodation" || value.startsWith("accommodation."));
        const accommodationType = accommodation.includes(".") ? accommodation.split(".").pop() : "hotel";
        tags.tourism = /^(hotel|motel|hostel|guest_house)$/.test(accommodationType)
          ? accommodationType
          : "hotel";
      } else if (categories.some((value) => ["tourism", "entertainment", "leisure", "natural", "national_park"].includes(value) ||
          value.startsWith("tourism.") ||
          value.startsWith("entertainment.") || value.startsWith("leisure.") ||
          value.startsWith("natural."))) {
        tags.tourism = "attraction";
      }

      return {
        type: "geoapify",
        id: properties.place_id || feature.id || index,
        lat,
        lon,
        tags
      };
    }).filter(Boolean);
    return parseNearbyPlaces(elements, category, routePoints, radiusMiles, searchText);
  }

  async function fetchNearbyPlaces(queryText) {
    const failures = [];
    let emptyResult = null;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const retryDelays = endpoint.retryDelaysMs || [];
        let response;
        let body;
        for (let attempt = 0; ; attempt += 1) {
          response = await fetch(endpoint.url, {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
            },
            body: new URLSearchParams({ data: queryText }),
            signal: AbortSignal.timeout(35000)
          });
          body = await response.text();
          if (response.ok || attempt >= retryDelays.length ||
              !RETRYABLE_OVERPASS_STATUS_CODES.has(response.status)) break;
          await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
        }
        const detail = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
        }
        if (!(response.headers.get("content-type") || "").toLowerCase().includes("json")) {
          throw new Error(`returned non-JSON data${detail ? `: ${detail}` : ""}`);
        }
        let result;
        try {
          result = JSON.parse(body);
        } catch {
          throw new Error("returned malformed JSON.");
        }
        if (!Array.isArray(result.elements) || result.remark) {
          throw new Error(result.remark || "returned incomplete place data.");
        }
        if (result.elements.length) return result;
        emptyResult = result;
      } catch (error) {
        failures.push(`${endpoint.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (emptyResult && !failures.length) return emptyResult;
    if (emptyResult) {
      throw new Error(`Some public place-search services failed, while the available service returned no places. ${failures.join(" | ")}`);
    }
    throw new Error(`All public place-search services failed. ${failures.join(" | ")}`);
  }

  function getPhotonSearchRegion(routeSamples, radiusMiles) {
    const latitudeBuffer = (radiusMiles + 1) / 69.1;
    const latitudes = routeSamples.map(([lat]) => lat);
    const longitudes = routeSamples.map(([, lon]) => lon);
    const minLat = Math.min(...latitudes);
    const maxLat = Math.max(...latitudes);
    const middleLat = (minLat + maxLat) / 2;
    const longitudeBuffer = (radiusMiles + 1) /
      Math.max(0.1, 69.1 * Math.cos(middleLat * Math.PI / 180));
    const minLon = Math.min(...longitudes) - longitudeBuffer;
    const maxLon = Math.max(...longitudes) + longitudeBuffer;
    const center = routeSamples[Math.floor((routeSamples.length - 1) / 2)];
    return {
      bbox: [
        Math.max(-180, minLon),
        Math.max(-90, minLat - latitudeBuffer),
        Math.min(180, maxLon),
        Math.min(90, maxLat + latitudeBuffer)
      ].join(","),
      lat: center[0],
      lon: center[1]
    };
  }

  async function fetchPhotonPlaces(searchText, routeSamples, radiusMiles) {
    const terms = getPlaceSearchTerms(searchText);
    const region = getPhotonSearchRegion(routeSamples, radiusMiles);
    const requests = terms.map(async (term) => {
      const params = new URLSearchParams({
        q: term,
        bbox: region.bbox,
        lat: String(region.lat),
        lon: String(region.lon),
        limit: "50",
        lang: "en"
      });
      const request = () => fetch(`${PHOTON_ENDPOINT}?${params}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(15000)
      });
      let response;
      try {
        response = await request();
      } catch (error) {
        if (!(error instanceof TypeError) && error?.name !== "TimeoutError") throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
        response = await request();
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("returned malformed JSON.");
      }
      if (!Array.isArray(result.features)) throw new Error("returned incomplete place data.");
      return result.features.map((feature) => {
        const properties = feature.properties || {};
        const coordinates = feature.geometry?.coordinates || [];
        const lat = Number(coordinates[1]);
        const lon = Number(coordinates[0]);
        const tags = {};
        if (properties.osm_key && properties.osm_value) tags[properties.osm_key] = properties.osm_value;
        if (properties.name) tags.name = properties.name;
        if (properties.brand || properties.extra?.brand) tags.brand = properties.brand || properties.extra.brand;
        if (properties.operator || properties.extra?.operator) tags.operator = properties.operator || properties.extra.operator;
        if (properties.housenumber) tags["addr:housenumber"] = properties.housenumber;
        if (properties.street) tags["addr:street"] = properties.street;
        if (properties.city) tags["addr:city"] = properties.city;
        if (properties.state) tags["addr:state"] = properties.state;
        const type = { N: "node", W: "way", R: "relation" }[properties.osm_type] || "node";
        const id = properties.osm_id ?? `photon-${lat.toFixed(5)}-${lon.toFixed(5)}`;
        return { type, id, lat, lon, tags };
      });
    });
    const results = await Promise.allSettled(requests);
    const elements = [];
    const failures = [];
    results.forEach((result) => {
      if (result.status === "fulfilled") elements.push(...result.value);
      else failures.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
    });
    if (!elements.length && failures.length) {
      throw new Error(`Photon search failed: ${failures.join(" | ")}`);
    }
    return elements;
  }

  function nearestRoutePoint(location, routePoints) {
    let nearest = null;
    let nearestMiles = Infinity;
    let distanceAlongRoute = 0;
    let nearestDistanceAlongRoute = 0;
    const latScale = 69.1;
    const lonScale = latScale * Math.cos(location.lat * Math.PI / 180);
    for (let index = 1; index < routePoints.length; index += 1) {
      const start = routePoints[index - 1];
      const end = routePoints[index];
      const segmentMiles = haversineMiles(
        { lat: start[0], lon: start[1] },
        { lat: end[0], lon: end[1] }
      );
      const startX = (start[1] - location.lon) * lonScale;
      const startY = (start[0] - location.lat) * latScale;
      const endX = (end[1] - location.lon) * lonScale;
      const endY = (end[0] - location.lat) * latScale;
      const dx = endX - startX;
      const dy = endY - startY;
      const lengthSquared = dx * dx + dy * dy;
      const ratio = lengthSquared ? Math.max(0, Math.min(1, -(startX * dx + startY * dy) / lengthSquared)) : 0;
      const candidate = {
        lat: start[0] + (end[0] - start[0]) * ratio,
        lon: start[1] + (end[1] - start[1]) * ratio
      };
      const miles = haversineMiles(location, candidate);
      if (miles < nearestMiles) {
        nearest = candidate;
        nearestMiles = miles;
        nearestDistanceAlongRoute = distanceAlongRoute + segmentMiles * ratio;
      }
      distanceAlongRoute += segmentMiles;
    }
    return nearest ? {
      point: nearest,
      distanceMiles: nearestMiles,
      distanceAlongRouteMiles: nearestDistanceAlongRoute
    } : null;
  }

  function getPlaceCategory(tags, fallback) {
    if (tags.amenity === "fuel") return "fuel";
    if (tags.amenity === "fast_food") return "fastfood";
    if (tags.amenity === "restaurant" || tags.amenity === "cafe") return "restaurants";
    if (/^(hotel|motel|hostel|guest_house)$/.test(tags.tourism || "")) return "hotels";
    if (/^(services|rest_area)$/.test(tags.highway || "")) return "restareas";
    if (/^(attraction|museum|viewpoint|zoo|theme_park)$/.test(tags.tourism || "")) return "attractions";
    if (tags.name || tags.brand || tags.operator) return "businesses";
    return fallback;
  }

  function getDistanceFromLastFuelStop(routeDistanceMiles, routePoints) {
    let lastStopDistance = 0;
    let lastStopName = state.origin.name || "Beginning of the drive";
    for (const stop of state.stops) {
      if (stop.type !== "fuel" || !hasCoordinates(stop)) continue;
      const routePosition = nearestRoutePoint(stop, routePoints);
      if (routePosition && routePosition.distanceAlongRouteMiles <= routeDistanceMiles &&
          routePosition.distanceAlongRouteMiles >= lastStopDistance) {
        lastStopDistance = routePosition.distanceAlongRouteMiles;
        lastStopName = stop.name || "Last fuel stop";
      }
    }
    return {
      distanceMiles: Math.max(0, routeDistanceMiles - lastStopDistance),
      fromName: lastStopName
    };
  }

  function parseNearbyPlaces(elements, category, routePoints, radiusMiles, searchText) {
    const places = new Map();
    elements.forEach((element) => {
      const tags = element.tags || {};
      const lat = Number(element.lat ?? element.center?.lat);
      const lon = Number(element.lon ?? element.center?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const nearest = nearestRoutePoint({ lat, lon }, routePoints);
      if (!nearest || nearest.distanceMiles > radiusMiles + 0.2) return;
      const name = tags.name || tags.brand || tags.operator || `${PLACE_CATEGORIES[category].label} (unnamed)`;
      const searchableText = `${name} ${tags.brand || ""} ${tags.operator || ""}`.toLocaleLowerCase();
      if (searchText && !getPlaceSearchTerms(searchText).some((term) => searchableText.includes(term))) return;
      const addressParts = [
        [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" "),
        tags["addr:city"],
        tags["addr:state"]
      ].filter(Boolean);
      const id = `${element.type}/${element.id}`;
      if (!places.has(id)) {
        places.set(id, {
          id,
          name,
          category: getPlaceCategory(tags, category),
          lat,
          lon,
          address: addressParts.join(", "),
          brand: tags.brand || "",
          operator: tags.operator || "",
          routeAnchor: nearest.point,
          offRouteMiles: nearest.distanceMiles,
          distanceAlongRouteMiles: nearest.distanceAlongRouteMiles,
          ...getDistanceFromLastFuelStop(nearest.distanceAlongRouteMiles, routePoints)
        });
      }
    });
    return Array.from(places.values()).sort((a, b) => a.offRouteMiles - b.offRouteMiles);
  }

  async function searchNearbyPlaces() {
    const button = $("#find-places");
    const category = selectedPlaceCategory;
    const radiusMiles = Number($("#place-radius").value);
    const searchText = $("#place-query").value.trim().replace(/[\u0000-\u001f]/g, "").slice(0, 80);
    const token = ++placeSearchToken;
    let usedGeoapify = false;
    let geoapifyAttempted = false;
    let geoapifyHadNoMatches = false;
    let usedPhotonFallback = false;
    setLoading(button, true, "Searching…");
    placeSearchStatus = `Searching for ${PLACE_CATEGORIES[category].label.toLowerCase()} within ${formatDistance(radiusMiles)} of the route.`;
    renderPlacesList();
    try {
      const routePoints = getRoutePolyline();
      const samples = sampleRoutePolyline(routePoints, radiusMiles);
      const queryText = buildOverpassQuery(samples, Math.round(radiusMiles * 1609.344), category, searchText);
      let geoapifyError = null;
      let allPlaces = [];
      geoapifyAttempted = Boolean(geoapifyApiKey &&
        (searchText || (GEOAPIFY_CATEGORIES[category] || []).length));
      if (geoapifyAttempted) {
        try {
          const features = await fetchGeoapifyPlaces(searchText, samples, radiusMiles, category);
          if (token !== placeSearchToken) return;
          allPlaces = parseGeoapifyPlaces(features, category, routePoints, radiusMiles, searchText);
          usedGeoapify = allPlaces.length > 0;
          geoapifyHadNoMatches = !usedGeoapify;
        } catch (error) {
          geoapifyError = error;
        }
      }

      let overpassResult = null;
      let overpassError = null;
      if (!allPlaces.length) {
        try {
          overpassResult = await fetchNearbyPlaces(queryText);
        } catch (error) {
          overpassError = error;
        }
      }
      if (token !== placeSearchToken) return;
      if (!allPlaces.length && overpassResult) {
        allPlaces = parseNearbyPlaces(overpassResult.elements, category, routePoints, radiusMiles, searchText);
      }
      let photonError = null;
      if (!allPlaces.length && searchText) {
        try {
          const photonElements = await fetchPhotonPlaces(searchText, samples, radiusMiles);
          if (token !== placeSearchToken) return;
          allPlaces = parseNearbyPlaces(photonElements, category, routePoints, radiusMiles, searchText);
          usedPhotonFallback = allPlaces.length > 0;
        } catch (error) {
          photonError = error;
        }
      }
      if (!allPlaces.length) {
        const failures = [];
        if (geoapifyError) failures.push(`Geoapify search failed: ${geoapifyError.message}`);
        if (overpassError) failures.push(`OpenStreetMap search failed: ${overpassError.message}`);
        if (photonError) failures.push(`Photon search failed: ${photonError.message}`);
        if (failures.length) throw new Error(failures.join(" | "));
      }
      nearbyPlaces = allPlaces.slice(0, MAX_NEARBY_PLACES);
      placeResultsCategory = category;
      placeResultsQuery = searchText;
      placeResultsRadius = radiusMiles;
      placeResultsProvider = usedGeoapify ? "Geoapify" : usedPhotonFallback ? "Photon" : "OpenStreetMap";
      placeSearchStatus = nearbyPlaces.length
        ? allPlaces.length > MAX_NEARBY_PLACES
          ? `Showing the ${MAX_NEARBY_PLACES} closest results from ${allPlaces.length} places found. Select a map pin or estimate a detour from the list.`
          : `Found ${nearbyPlaces.length} ${nearbyPlaces.length === 1 ? "place" : "places"}. Select a map pin or estimate a detour from the list.`
        : "No places were found in this route corridor. Try a wider search corridor or another category.";
      if (nearbyPlaces.length) placeSearchStatus += ` Results provided through ${placeResultsProvider}.`;
      if (geoapifyError && !usedGeoapify) {
        placeSearchStatus += ` Geoapify failed (${geoapifyError.message}); ${
          nearbyPlaces.length ? "fallback results are shown." : "fallback services were checked."
        }`;
      } else if (geoapifyAttempted && geoapifyHadNoMatches && !usedGeoapify) {
        placeSearchStatus += " Geoapify returned no in-corridor matches; fallback services were checked.";
      } else if (nearbyPlaces.length && !geoapifyApiKey) {
        placeSearchStatus += " Geoapify is not configured in this browser; public fallbacks were used.";
      } else if (geoapifyApiKey && !searchText && !(GEOAPIFY_CATEGORIES[category] || []).length) {
        placeSearchStatus += " Geoapify has no rest-area category; OpenStreetMap was used.";
      }
      if (!window.L) placeSearchStatus += " Map pins are unavailable because the map library did not load.";
      if (state.route.status !== "live" || !state.route.geometry?.length) {
        placeSearchStatus += " The search follows a straight-line estimate between trip locations, not live road geometry.";
      }
      renderPlacesList();
      renderMap(false);
    } catch (error) {
      if (token !== placeSearchToken) return;
      placeSearchStatus = `Could not search for places: ${error.message}`;
      if (placeResultsCategory) {
        placeSearchStatus += ` Previous ${PLACE_CATEGORIES[placeResultsCategory].label.toLowerCase()} results remain shown.`;
      }
      renderPlacesList();
    } finally {
      setLoading(button, false);
    }
  }

  function visibleNearbyPlaces() {
    const query = $("#place-query").value.trim().toLocaleLowerCase();
    const searchTerms = getPlaceSearchTerms(query);
    return nearbyPlaces.filter((place) => !query ||
      searchTerms.some((term) => `${place.name} ${place.brand} ${place.operator}`.toLocaleLowerCase().includes(term)));
  }

  function renderPlacesList() {
    const status = $("#place-status");
    if (!status) return;
    status.textContent = placeSearchStatus;
    status.classList.toggle("error", placeSearchStatus.startsWith("Could not"));
    const resultLabel = $("#place-results-label");
    const results = $("#place-results");
    results.replaceChildren();
    if (!placeResultsCategory) {
      resultLabel.textContent = "";
      return;
    }
    resultLabel.textContent = placeResultsQuery
      ? `Matches for "${placeResultsQuery}" · within ${formatDistance(placeResultsRadius)} of the route`
      : `${PLACE_CATEGORIES[placeResultsCategory].label} · within ${formatDistance(placeResultsRadius)} of the route`;
    const visible = visibleNearbyPlaces();
    if (!visible.length) {
      const empty = document.createElement("p");
      empty.className = "place-result-detail";
      empty.textContent = nearbyPlaces.length
        ? "No loaded places match that name or brand."
        : "No matching places are available.";
      results.append(empty);
      return;
    }
    visible.slice(0, MAX_NEARBY_PLACES).forEach((place) => {
      const row = document.createElement("article");
      row.className = "place-result";
      const copy = document.createElement("div");
      const name = document.createElement("div");
      name.className = "place-result-name";
      name.textContent = place.name;
      const detail = document.createElement("div");
      detail.className = "place-result-detail";
      detail.textContent = [place.brand && place.brand !== place.name ? place.brand : "", place.address,
        `${formatDistance(place.offRouteMiles)} from route`,
        `${formatDistance(place.distanceMiles)} along route from ${place.fromName}`].filter(Boolean).join(" · ");
      copy.append(name, detail);
      if (place.detour) {
        const detour = document.createElement("div");
        detour.className = "place-result-detour";
        detour.textContent = `Round trip detour: ${formatDuration(place.detour.durationSeconds)} · ${formatDistance(place.detour.distanceMiles)} extra`;
        copy.append(detour);
      } else if (place.detourStatus === "loading") {
        const detour = document.createElement("div");
        detour.className = "place-result-detour";
        detour.textContent = "Estimating round-trip detour…";
        copy.append(detour);
      } else if (place.detourError) {
        const detour = document.createElement("div");
        detour.className = "place-result-detour";
        detour.textContent = `Detour unavailable: ${place.detourError}`;
        copy.append(detour);
      }

      const actions = document.createElement("div");
      actions.className = "place-result-actions";
      const estimate = document.createElement("button");
      estimate.type = "button";
      estimate.textContent = place.detour ? "Show on map" : "Estimate detour";
      estimate.addEventListener("click", () => focusNearbyPlace(place));
      actions.append(estimate);
      if (place.detour || place.detourError) {
        const add = document.createElement("button");
        add.type = "button";
        add.className = "add-place-stop";
        add.textContent = place.detour ? "Add stop" : "Add without estimate";
        add.addEventListener("click", () => prepareStopFromPlace(place));
        actions.append(add);
      }
      row.append(copy, actions);
      results.append(row);
    });
  }

  function createPlacePopup(place) {
    const popup = document.createElement("div");
    popup.className = "place-popup";
    const title = document.createElement("strong");
    title.textContent = place.name;
    const detail = document.createElement("span");
    detail.className = "place-popup-detail";
    detail.textContent = [PLACE_CATEGORIES[place.category].label, place.address].filter(Boolean).join(" · ");
    const progress = document.createElement("span");
    progress.className = "place-popup-progress";
    progress.textContent = `${formatDistance(place.distanceMiles)} along route from ${place.fromName}`;
    const status = document.createElement("span");
    status.className = "place-popup-status";
    status.setAttribute("role", "status");
    const add = document.createElement("button");
    add.type = "button";
    add.className = "add-place-stop";
    add.textContent = "Add stop";
    add.hidden = true;
    add.addEventListener("click", () => prepareStopFromPlace(place));
    popup.append(title, detail, progress, status, add);
    updatePlacePopup(popup, place);
    return popup;
  }

  function updatePlacePopup(popup, place) {
    if (!popup || !popup.querySelector) return;
    const status = popup.querySelector(".place-popup-status");
    const add = popup.querySelector(".add-place-stop");
    if (place.detour) {
      status.textContent = `Round trip detour: ${formatDuration(place.detour.durationSeconds)} · ${formatDistance(place.detour.distanceMiles)} extra. OSRM estimate.`;
      add.hidden = false;
    } else if (place.detourStatus === "loading") {
      status.textContent = "Estimating round-trip detour…";
      add.hidden = true;
    } else if (place.detourError) {
      status.textContent = `Detour estimate unavailable: ${place.detourError}`;
      add.textContent = "Add stop without estimate";
      add.hidden = false;
    } else {
      status.textContent = "Select the pin to estimate the round-trip detour.";
      add.hidden = true;
    }
  }

  function focusNearbyPlace(place) {
    if (map && placeLayers) {
      map.setView([place.lat, place.lon], Math.max(map.getZoom(), 11));
      const marker = placeLayers.getLayers().find((layer) => layer._wayfarerPlaceId === place.id);
      if (marker) {
        marker.openPopup();
        inspectNearbyPlace(place, marker);
        return;
      }
    }
    inspectNearbyPlace(place, null);
  }

  async function inspectNearbyPlace(place, marker) {
    selectedPlaceId = place.id;
    selectedDetour = place.detour || null;
    if (detourLayers) {
      detourLayers.clearLayers();
      if (selectedDetour?.geometry?.length > 1) {
        L.polyline(selectedDetour.geometry, {
          color: "#765ca5", weight: 4, opacity: 0.9, lineCap: "round", className: "place-detour-line"
        }).addTo(detourLayers);
      }
    }
    if (place.detour || place.detourPromise) {
      updatePlacePopup(marker?.getPopup()?.getContent(), place);
      renderPlacesList();
      return;
    }

    place.detourStatus = "loading";
    place.detourError = "";
    updatePlacePopup(marker?.getPopup()?.getContent(), place);
    renderPlacesList();
    place.detourPromise = (async () => {
      const routePoints = getRoutePolyline();
      const nearest = nearestRoutePoint(place, routePoints);
      if (!nearest) throw new Error("A point on the route could not be found.");
      const anchor = nearest.point;
      const coordinates = `${anchor.lon},${anchor.lat};${place.lon},${place.lat};${anchor.lon},${anchor.lat}`;
      const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&alternatives=false&steps=false`;
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error(`Routing service returned ${response.status}.`);
      if (!(response.headers.get("content-type") || "").toLowerCase().includes("json")) {
        throw new Error("Routing service returned an error response instead of a detour.");
      }
      const result = await response.json();
      if (result.code !== "Ok" || !result.routes?.length) {
        throw new Error("The routing service could not find a round-trip detour.");
      }
      if (!nearbyPlaces.includes(place)) return;
      const route = result.routes[0];
      place.detour = {
        durationSeconds: route.duration,
        distanceMiles: route.distance * MILES_PER_KILOMETER / 1000,
        geometry: (route.geometry?.coordinates || []).map(([lon, lat]) => [lat, lon])
      };
      place.routeAnchor = anchor;
      place.detourStatus = "ready";
      place.detourError = "";
      if (selectedPlaceId === place.id) {
        selectedDetour = place.detour;
        if (detourLayers && place.detour.geometry.length > 1) {
          L.polyline(place.detour.geometry, {
            color: "#765ca5", weight: 4, opacity: 0.9, lineCap: "round", className: "place-detour-line"
          }).addTo(detourLayers);
        }
      }
    })().catch((error) => {
      if (nearbyPlaces.includes(place)) {
        place.detourStatus = "unavailable";
        place.detourError = error.message || "Routing service unavailable.";
      }
    }).finally(() => {
      place.detourPromise = null;
      updatePlacePopup(marker?.getPopup()?.getContent(), place);
      renderPlacesList();
    });
    await place.detourPromise;
  }

  function prepareStopFromPlace(place) {
    const config = PLACE_CATEGORIES[place.category];
    pendingStopPlace = place;
    $("#new-stop-name").value = place.name;
    $("#new-stop-type").value = config.stopType;
    $("#new-stop-duration-unit").value = config.durationUnit;
    $("#new-stop-duration-unit").dataset.currentUnit = config.durationUnit;
    $("#new-stop-duration").value = String(config.durationUnit === "hours"
      ? config.durationMinutes / 60
      : config.durationMinutes);
    $("#new-stop-duration").max = config.durationUnit === "hours" ? "168" : "10080";
    $("#new-stop-duration").step = config.durationUnit === "hours" ? "0.25" : "1";
    $("#add-stop-form").hidden = false;
    $("#new-stop-duration").focus();
    $("#stops-title").scrollIntoView({ behavior: "smooth", block: "start" });
    showAlert("Place selected. Adjust the stop duration if needed, then add it to your itinerary.", "info");
  }

  function clearNearbyPlaces(message) {
    placeSearchToken += 1;
    nearbyPlaces = [];
    placeResultsCategory = null;
    placeResultsQuery = "";
    placeResultsRadius = null;
    selectedPlaceId = null;
    selectedDetour = null;
    placeSearchStatus = message || "Search near your planned route to see nearby options and map pins.";
    renderPlacesList();
  }

  function renderSchematicMap() {
    const element = $("#map");
    const points = [state.origin, ...state.stops, state.destination];
    const stopPoints = points.slice(1, -1);
    const labels = points.map((point, index) => {
      const x = 70 + index * (860 / Math.max(1, points.length - 1));
      const y = index % 2 === 0 ? 170 : 115;
      return { x, y, label: point.name || (index === 0 ? "Start" : "Stop") };
    });
    const polyline = labels.map((point) => `${point.x},${point.y}`).join(" ");
    const circles = labels.map((point, index) => `<circle cx="${point.x}" cy="${point.y}" r="${index === 0 || index === labels.length - 1 ? 10 : 7}" fill="${index === 0 ? "#4f825d" : index === labels.length - 1 ? "#c9755b" : "#bd9354"}" stroke="#fffefa" stroke-width="4"/><text x="${point.x}" y="${point.y + 31}" text-anchor="middle" class="schematic-label">${escapeHTML(point.label.slice(0, 26))}</text>`).join("");
    element.innerHTML = `<div class="schematic-map"><svg viewBox="0 0 1000 280" role="img" aria-label="Schematic route from ${escapeHTML(state.origin.name)} to ${escapeHTML(state.destination.name)}"><path d="M0 50 C220 85 310 15 520 45 S810 100 1000 30" fill="none" stroke="#d7ddcb" stroke-width="24"/><path d="M0 220 C230 170 370 250 610 210 S850 175 1000 236" fill="none" stroke="#d7ddcb" stroke-width="18"/><path d="M0 135 C150 115 220 165 330 138 S520 90 640 130 S850 180 1000 120" fill="none" stroke="#fffefa" stroke-width="13"/><polyline points="${polyline}" fill="none" stroke="#447c55" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><polyline points="${polyline}" fill="none" stroke="#fffefa" stroke-width="2" stroke-dasharray="2 10"/>${circles}<text x="20" y="24" class="schematic-subtitle">SCHEMATIC ROUTE · BASE MAP OFFLINE</text></svg></div>`;
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function handleStopAction(button) {
    const row = button.closest("[data-stop-id]");
    const index = state.stops.findIndex((stop) => stop.id === row.dataset.stopId);
    if (index < 0) return;
    const action = button.dataset.stopAction;
    if (action === "remove") {
      state.stops.splice(index, 1);
    } else if (action === "up" && index > 0) {
      [state.stops[index - 1], state.stops[index]] = [state.stops[index], state.stops[index - 1]];
    } else if (action === "down" && index < state.stops.length - 1) {
      [state.stops[index + 1], state.stops[index]] = [state.stops[index], state.stops[index + 1]];
    }
    invalidateRoute();
    dirty = true;
    renderStops();
    updateAllComputed();
    showAlert("Stop order changed. Recalculate the route to refresh directions.", "info");
  }

  function addStop(name, type, duration, location, durationUnit) {
    state.stops.push({
      id: makeId(),
      name,
      address: location?.address || name,
      lat: hasCoordinates(location) ? Number(location.lat) : null,
      lon: hasCoordinates(location) ? Number(location.lon) : null,
      geocodeStatus: hasCoordinates(location) ? "live" : "unavailable",
      type,
      durationMinutes: duration,
      durationUnit: durationUnit === "hours" ? "hours" : "minutes",
      isWaypoint: true,
      isOvernight: type === "overnight",
      fuelAddedGallons: 0,
      lodgingCost: 0,
      notes: ""
    });
    invalidateRoute();
    dirty = true;
    renderStops();
    updateAllComputed();
    $("#add-stop-form").hidden = true;
    $("#new-stop-name").value = "";
    $("#new-stop-duration").value = "15";
    $("#new-stop-duration-unit").value = "minutes";
    $("#new-stop-duration-unit").dataset.currentUnit = "minutes";
    $("#new-stop-duration").max = "10080";
    $("#new-stop-duration").step = "1";
    pendingStopPlace = null;
    showAlert("Stop added. Recalculate the route to include it in directions.", "info");
  }

  function getSavedTrips() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("Saved trip data is not a list.");
      if (parsed.some((trip) => !isTripShape(trip))) {
        showAlert("Some saved trips are malformed or use an unsupported version. Valid trips remain available.", "error");
      }
      return parsed.filter(isTripShape);
    } catch (error) {
      showAlert(`Saved trips could not be read: ${error.message}`, "error");
      return [];
    }
  }

  function isTripShape(trip) {
    return trip && trip.schemaVersion === CURRENT_SCHEMA && typeof trip.id === "string" &&
      trip.origin && typeof trip.origin.name === "string" &&
      trip.destination && typeof trip.destination.name === "string" &&
      trip.route && Array.isArray(trip.stops) && trip.vehicle && trip.budget &&
      Array.isArray(trip.packingItems);
  }

  function saveTrip() {
    const failures = validateTrip();
    if (failures.length) {
      showAlert(failures[0], "error");
      return;
    }
    state.updatedAt = new Date().toISOString();
    state.schemaVersion = CURRENT_SCHEMA;
    const index = savedTrips.findIndex((trip) => trip.id === state.id);
    if (index >= 0) savedTrips[index] = structuredClone(state);
    else savedTrips.push(structuredClone(state));
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(savedTrips));
      dirty = false;
      renderSavedTrips();
      $("#saved-trips").value = state.id;
      showAlert(`“${state.name || "Untitled trip"}” saved in this browser.`, "info");
    } catch (error) {
      showAlert(`Trip could not be saved in this browser: ${error.message}. Export a JSON copy to keep it.`, "error");
    }
  }

  function loadTrip(id) {
    const trip = savedTrips.find((item) => item.id === id);
    if (!trip) return;
    if (dirty && !window.confirm("Discard your unsaved changes and open this saved trip?")) {
      $("#saved-trips").value = state.id;
      return;
    }
    state = structuredClone(trip);
    dirty = false;
    routeAlternatives = [];
    clearNearbyPlaces("Trip changed. Search near this trip's route to see nearby options.");
    clearAlert();
    renderAll();
    restoreVehicleControls();
    showAlert(`Opened “${state.name || "Untitled trip"}”.`, "info");
  }

  function deleteTrip() {
    const index = savedTrips.findIndex((trip) => trip.id === state.id);
    if (index < 0) {
      showAlert("Save this trip before deleting it from saved trips.", "error");
      return;
    }
    if (!window.confirm(`Delete “${savedTrips[index].name || "Untitled trip"}” from this browser?`)) return;
    savedTrips.splice(index, 1);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(savedTrips));
      state = createDemoTrip();
      dirty = false;
      routeAlternatives = [];
      clearNearbyPlaces();
      clearAlert();
      renderAll();
      showAlert("Saved trip deleted. The sample preview is open.", "info");
    } catch (error) {
      showAlert(`Trip could not be deleted: ${error.message}`, "error");
    }
  }

  function exportTrip() {
    const payload = {
      ...structuredClone(state),
      exportedAt: new Date().toISOString(),
      exportNotice: "Estimates are for planning only; verify route details with a navigation provider before driving."
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(state.name || "road-trip").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "road-trip"}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showAlert("Trip plan exported as JSON. Estimate and provider status are included.", "info");
  }

  async function importTrip(file) {
    if (!file) return;
    try {
      const raw = await file.text();
      if (raw.length > 2_000_000) throw new Error("The file is larger than 2 MB.");
      const trip = JSON.parse(raw);
      if (!isTripShape(trip)) throw new Error("This file is malformed or uses an unsupported trip schema.");
      if (!window.confirm(`Import “${trip.name || "Untitled trip"}” and replace the current plan?`)) return;
      delete trip.exportedAt;
      delete trip.exportNotice;
      state = trip;
      state.id = makeId();
      dirty = true;
      routeAlternatives = [];
      clearNearbyPlaces("Trip imported. Search near this route to see nearby options.");
      renderAll();
      restoreVehicleControls();
      showAlert("Trip imported. Save it to keep it in this browser.", "info");
    } catch (error) {
      showAlert(`Could not import trip: ${error.message}`, "error");
    } finally {
      $("#import-file").value = "";
    }
  }

  function clearLocalData() {
    if (!window.confirm("Clear all saved Wayfarer trips from this browser? This cannot be undone.")) return;
    try {
      localStorage.removeItem(STORE_KEY);
      savedTrips = [];
      state = createDemoTrip();
      dirty = false;
      routeAlternatives = [];
      clearNearbyPlaces();
      renderAll();
      showAlert("All saved trip data was cleared from this browser.", "info");
    } catch (error) {
      showAlert(`Local trip data could not be cleared: ${error.message}`, "error");
    }
  }

  function changeTravelers(amount) {
    const next = Math.min(100, Math.max(1, Number(state.budget.travelers) + amount));
    state.budget.travelers = next;
    $("#travelers").value = String(next);
    markDirty();
    updateAllComputed();
  }

  function handleInput(event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return;
    if (input.id === "unit-system") {
      updateUnits(input.value);
      return;
    }
    if (input.matches("[data-packing-id]")) {
      const item = state.packingItems.find((packing) => packing.id === input.dataset.packingId);
      if (item) {
        item.checked = input.checked;
        input.closest(".packing-item").classList.toggle("checked", input.checked);
        markDirty();
      }
      return;
    }
    const editableFieldIds = new Set([
      "trip-name", "origin-name", "destination-name", "departure-time",
      "route-preference", "max-driving", "fuel-economy",
      "minimum-break",
      "tank-capacity", "current-fuel", "fuel-reserve", "fuel-price",
      "travelers", "food-cost", "lodging-cost", "toll-cost", "misc-cost"
    ]);
    if (!editableFieldIds.has(input.id) && !input.matches("[data-stop-field]")) return;
    updateStateFromInput(input);
  }

  function setupEvents() {
    document.addEventListener("input", handleInput);
    document.addEventListener("change", (event) => {
      if (event.target.matches("#vehicle-year, #vehicle-make, #vehicle-model, #vehicle-option")) {
        handleVehicleSelectorChange(event.target);
        return;
      }
      if (event.target.matches("[data-stop-field]")) {
        updateStateFromInput(event.target);
        if (event.target.dataset.stopField === "type" || event.target.dataset.stopField === "durationUnit") {
          renderStops();
          if (event.target.dataset.stopField === "type") renderMap(false);
        }
      }
    });

    $("#calculate-route").addEventListener("click", calculateRoute);
    $("#use-manual-route").addEventListener("click", useManualRoute);
    $("#swap-locations").addEventListener("click", () => {
      const oldOrigin = state.origin;
      state.origin = state.destination;
      state.destination = oldOrigin;
      state.origin.id = "origin";
      state.destination.id = "destination";
      invalidateRoute();
      dirty = true;
      renderAll();
      showAlert("Starting point and destination swapped. Recalculate to refresh route directions.", "info");
    });
    $("#add-stop").addEventListener("click", () => {
      pendingStopPlace = null;
      $("#add-stop-form").hidden = false;
      $("#new-stop-name").value = "";
      $("#new-stop-duration").value = "15";
      $("#new-stop-duration-unit").value = "minutes";
      $("#new-stop-duration-unit").dataset.currentUnit = "minutes";
      $("#new-stop-duration").max = "10080";
      $("#new-stop-duration").step = "1";
      $("#new-stop-name").focus();
    });
    $("#cancel-add-stop").addEventListener("click", () => {
      $("#add-stop-form").hidden = true;
      pendingStopPlace = null;
    });
    $("#new-stop-name").addEventListener("input", () => {
      if (pendingStopPlace && $("#new-stop-name").value.trim() !== pendingStopPlace.name) pendingStopPlace = null;
    });
    $("#new-stop-duration-unit").addEventListener("change", (event) => {
      const input = $("#new-stop-duration");
      const previousUnit = event.target.dataset.currentUnit === "hours" ? "hours" : "minutes";
      const nextUnit = event.target.value === "hours" ? "hours" : "minutes";
      const amount = Number(input.value);
      if (Number.isFinite(amount) && amount >= 0) {
        const minutes = amount * (previousUnit === "hours" ? 60 : 1);
        input.value = String(minutes / (nextUnit === "hours" ? 60 : 1));
      }
      event.target.dataset.currentUnit = nextUnit;
      input.max = nextUnit === "hours" ? "168" : "10080";
      input.step = nextUnit === "hours" ? "0.25" : "1";
    });
    $("#add-stop-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("#new-stop-name").value.trim();
      const durationAmount = Number($("#new-stop-duration").value);
      const durationUnit = $("#new-stop-duration-unit").value;
      const duration = durationAmount * (durationUnit === "hours" ? 60 : 1);
      if (!name || !Number.isFinite(duration) || duration < 0 || duration > 10080) {
        showAlert("Enter a stop location and duration from 0 to 10,080 minutes (0 to 168 hours).", "error");
        return;
      }
      const place = pendingStopPlace && pendingStopPlace.name === name ? pendingStopPlace : null;
      addStop(name, $("#new-stop-type").value, duration, place, durationUnit);
    });
    $("#stop-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-stop-action]");
      if (button) handleStopAction(button);
    });
    $("#stop-list").addEventListener("change", (event) => {
      if (event.target.matches("[data-stop-field]")) {
        updateStateFromInput(event.target);
        if (event.target.dataset.stopField === "type") renderStops();
      }
    });
    $("#packing-list").addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove-packing]");
      if (!button) return;
      state.packingItems = state.packingItems.filter((item) => item.id !== button.dataset.removePacking);
      renderPacking();
      markDirty();
    });
    $("#add-packing-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#new-packing-item");
      const name = input.value.trim();
      if (!name) return;
      if (state.packingItems.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
        showAlert("That item is already on the packing list.", "error");
        return;
      }
      state.packingItems.push({ id: makeId(), name, checked: false, isCustom: true });
      input.value = "";
      renderPacking();
      markDirty();
    });
    $("#reset-packing").addEventListener("click", () => {
      state.packingItems.forEach((item) => { item.checked = false; });
      renderPacking();
      markDirty("Packing checklist reset. Custom items were kept.");
    });
    $("#saved-trips").addEventListener("change", (event) => {
      if (event.target.value) loadTrip(event.target.value);
    });
    $("#save-trip").addEventListener("click", saveTrip);
    $("#delete-trip").addEventListener("click", deleteTrip);
    $("#export-trip").addEventListener("click", exportTrip);
    $("#import-trip").addEventListener("click", () => $("#import-file").click());
    $("#import-file").addEventListener("change", (event) => importTrip(event.target.files[0]));
    $("#clear-data").addEventListener("click", clearLocalData);
    $("#retry-vehicle-lookup").addEventListener("click", () => {
      vehicleMenuCache.clear();
      resetVehicleMenu($("#vehicle-make"), "Select year first");
      resetVehicleMenu($("#vehicle-model"), "Select make first");
      resetVehicleMenu($("#vehicle-option"), "Select model first");
      loadVehicleYears();
    });
    $$("[data-traveler-step]").forEach((button) => {
      button.addEventListener("click", () => changeTravelers(Number(button.dataset.travelerStep)));
    });

    $("#confirm-location").addEventListener("click", () => {
      const selectedButton = $$(".location-option").find((button) => button.classList.contains("selected"));
      if (!selectedButton) return;
      const data = selectedButton.dataset.locationIndex;
      const selected = Number(data);
      const locations = Array.from($("#location-options").children).map((button) => ({
        name: button.querySelector("strong").textContent,
        address: button.querySelector("span").textContent,
        lat: Number(button.dataset.lat),
        lon: Number(button.dataset.lon),
        geocodeStatus: "live"
      }));
      closeLocationDialog(locations[selected]);
    });
    $("#cancel-location").addEventListener("click", () => closeLocationDialog(null));
    $("#location-dialog").addEventListener("cancel", (event) => {
      event.preventDefault();
      closeLocationDialog(null);
    });
    $("#location-options").addEventListener("click", (event) => {
      const button = event.target.closest("[data-location-index]");
      if (!button) return;
      const index = Number(button.dataset.locationIndex);
      chosenLocationIndex = index;
      $$(".location-option").forEach((option) => option.classList.toggle("selected", option === button));
      $("#confirm-location").disabled = false;
    });
    $("#unit-system").addEventListener("change", (event) => updateUnits(event.target.value));
    $("#place-categories").addEventListener("click", (event) => {
      const button = event.target.closest("[data-place-category]");
      if (!button) return;
      selectedPlaceCategory = button.dataset.placeCategory;
      $$("[data-place-category]").forEach((item) => {
        item.setAttribute("aria-pressed", String(item === button));
      });
    });
    $("#place-query").addEventListener("input", () => {
      renderPlacesList();
      renderMap(false);
    });
    $("#find-places").addEventListener("click", searchNearbyPlaces);
    $("#save-geoapify-key").addEventListener("click", saveGeoapifyApiKey);
    $("#clear-geoapify-key").addEventListener("click", clearGeoapifyApiKey);
    document.addEventListener("change", (event) => {
      if (event.target.matches("[data-packing-id]")) handleInput(event);
    });
    window.addEventListener("beforeunload", (event) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  function setupNavigation() {
    $$(".nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        $$(".nav-link").forEach((item) => item.classList.toggle("active", item === link));
      });
    });
  }

  function initialize() {
    savedTrips = getSavedTrips();
    setupEvents();
    setupNavigation();
    initializeGeoapifyKeySettings();
    initMap();
    renderAll();
    loadVehicleYears();
  }

  initialize();
})();
