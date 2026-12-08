# Wayfarer Road Trip Planner

Wayfarer is a browser-based planner for organizing road trips in one place. It is designed for individuals, families, and groups who want an approachable way to plan a route, schedule stops and breaks, estimate fuel and trip costs, and keep a packing checklist—without creating an account.

The app starts with a sample San Francisco–Los Angeles trip so you can explore the planner right away. Estimates and provider availability are clearly identified; the app is for planning, not turn-by-turn navigation.

## How to use it

1. Review the sample route, or enter an origin and destination and select **Calculate route**. Choose a departure time and route preference; unsupported preferences are marked unavailable.
2. Search near the route for gas stations, fast food, restaurants and cafes, hotels, rest areas, or attractions. Enter a business name such as **Costco** to search OpenStreetMap names, brands, and operators across place types in the selected corridor. Search results appear as clickable map dots and show how far along the route they are from the preceding planned fuel stop, or from the trip origin if there is none. Select a result to inspect its round-trip detour estimate, and explicitly add it as a stop if you want it in your itinerary.
3. Add, edit, or reorder stops. Enter each stop duration in minutes or hours. The timeline updates with estimated arrival times and break reminders.
4. Choose an exact vehicle using the model-year, make, model, and EPA engine/transmission selectors to load EPA combined fuel economy. Enter or confirm the tank capacity, current fuel, and trip-planning reserve; tank capacity and reserve are user-provided, not EPA data.
5. Review the fuel range and trip budget, set traveler and expense details, and update the packing checklist.
6. Save a trip in this browser, reopen or delete a saved trip, or export/import a JSON plan. Use the browser’s print command to print the itinerary.

Trips are stored in this browser’s local storage; there is no account or application backend. Export a JSON copy for a portable backup. Browser storage may be cleared by private browsing or browser settings.

## Screenshots

**Route, map, and vehicle planning**

![Wayfarer trip overview showing the route map and vehicle inputs](screenshots/01-trip-overview.jpg)

**Stops, timeline, and budget**

![Wayfarer itinerary showing a stop, trip timeline, break reminder, and budget](screenshots/02-fuel-and-budget.jpg)

## Run locally

The app uses plain HTML, CSS, and JavaScript. No package installation or build step is required. From the repository root, start Python’s built-in web server:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000> in a browser. Stop the server with Ctrl+C. An internet connection is needed for map tiles and live geocoding, routing, vehicle, and nearby-place data; the sample trip and manual route estimates provide a fallback when a provider is unavailable.

## Team contributions

- **Gabe Koenig (@gabekoenig)** — Implementation lead and app integration. Contributed the trip-planning application, route behavior and map geometry, vehicle/fuel workflow, and integration across the planner’s calculations and local trip features.
- **Daxton Roberts (@DaxR10)** — Specification and validation owner. Contributed the working MVP foundation and nearby-place search, stop-duration, and detour workflow, and maintains the specification and validation criteria.
- **Owen Alvord (@OwenAlvord)** — Documentation and product presentation. Responsible for this README, setup and provider documentation, app screenshots, and the team contribution report.

Team members review shared changes and test the features they work on.

## External resources and data sources

- [Leaflet](https://leafletjs.com/) — interactive map library, loaded from the [unpkg Leaflet distribution](https://unpkg.com/leaflet@1.9.4/dist/leaflet.js).
- [Esri World Street Map](https://goto.arcgisonline.com/maps/World_Street_Map) — map tiles via Esri's public ArcGIS service. The map displays the service's source attribution; tiles require an internet connection and are subject to Esri's terms and service availability.
- [OpenStreetMap](https://www.openstreetmap.org/) — nearby-place data and source data credited by the Esri basemap; see the [copyright and attribution requirements](https://www.openstreetmap.org/copyright).
- [Nominatim Search API](https://nominatim.org/release-docs/latest/api/Search/) — location search/geocoding. Requests are serialized with at least one second between searches; follow the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/). This community service has usage limits and is not for bulk or production geocoding.
- [OSRM routing API](https://project-osrm.org/docs/v5.24.0/api/#route-service) — driving directions and place-detour estimates via the [public OSRM demo service](https://router.project-osrm.org/). It is an unauthenticated demo service with no production availability guarantee. Fastest driving directions are used; shortest, toll-avoidance, and highway-avoidance options are unavailable.
- [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) and [OpenStreetMap data](https://www.openstreetmap.org/) — nearby places along a sampled route corridor. The app tries the [global](https://overpass-api.de/), [France](https://overpass.openstreetmap.fr/), and [Switzerland](https://overpass.osm.ch/) instances, then [VK Maps Overpass](https://maps.vk.com/osm/tools/overpass/), continuing after empty responses or errors. The global instance gets two exponential-backoff retries for HTTP 429/502/503/504 responses; VK Maps gets one retry for those responses. If a name search still has no matches, [Photon](https://photon.komoot.io/) searches one bounding box around the route before the app filters results to the selected corridor, retrying once after a connection or timeout failure. These community-run services may be incomplete, rate-limited, or unavailable; results are not ranked or curated recommendations.
- [FuelEconomy.gov Web Services](https://www.fueleconomy.gov/feg/ws/index.shtml) — EPA vehicle records and combined fuel economy. The app does not obtain tank capacity from this source.

No API keys are required or stored. The app does not request geolocation or send trips to an application backend. Place searches send sampled route coordinates, the selected category, and optional search name to the listed Overpass services; named-search fallbacks send a bounding box around the route and the search term to Photon. Route and detour requests send location coordinates to OSRM. Public service availability, terms, and rate limits may change. Manual route distance and driving-time estimates remain available if geocoding or routing is unavailable. Map tiles require a network connection; a schematic route is shown if the map library cannot load. Verify routes and driving conditions with a navigation service before travel.
