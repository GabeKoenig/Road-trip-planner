# Wayfarer Road Trip Planner

Wayfarer is a browser-based road trip planning MVP. It brings route planning, ordered stops, estimated fuel use, a trip timeline, a basic budget, packing checklist, and local trip saving into one responsive page.

## Run locally

The app is plain HTML, CSS, and JavaScript. No build step or package install is required. From the repository root, run:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Stop the server with Ctrl+C.

The sample San Francisco–Los Angeles plan loads immediately so the layout and estimates can be explored without entering data. Use **Calculate route** to request updated directions for the displayed locations.

## Data providers and limitations

- **Map tiles:** OpenStreetMap tile service, with attribution displayed on the map.
- **Geocoding:** Nominatim public search service. Requests are serialized with at least one second between searches. The service is community-run and has usage limits; do not use this app for bulk or production geocoding.
- **Driving directions:** the OSRM public demo server. It is an unauthenticated demo service without a production availability guarantee. Fastest driving directions are used. Shortest, toll-avoidance, and highway-avoidance options are shown as unavailable.
- No API keys are required or stored. The app does not request geolocation or send trips to an application backend.
- Public service availability, terms, and rate limits may change. The demo endpoints are for preview use, not a production deployment.

If geocoding or routing is unavailable, the app keeps the current plan and allows a manual route distance and driving-time estimate. Manual values are labeled as estimates. Map tiles require a network connection; a schematic route is shown if the map library cannot load. Trips are saved in this browser's local storage. Export a JSON copy for a portable backup.

## MVP interactions

- Edit origin and destination, then calculate a route.
- Add, reorder, edit, and remove stops.
- Edit vehicle, reserve, fuel price, driving interval, budget, and units.
- See fuel-range guidance, trip timing, and per-person cost recalculate as you work.
- Save, reopen, delete, export, and import trip plans in this browser.
- Print the itinerary with the browser's print command.

Route estimates are for planning only. Verify routes and driving conditions with a navigation service before travel.
