# Safety-aware routing (not connected yet)

The apps show straight-line compass guidance to the nearest staffed help point, which works offline.
Turn-by-turn "Safer vs Fastest" routes need a self-hosted router on the India OpenStreetMap extract:

```bash
# OSRM (foot profile), pilot area clipped to Visakhapatnam + Araku to keep it small
wget https://download.geofabrik.de/asia/india/southern-zone-latest.osm.pbf
osmium extract -b 82.5,17.5,83.5,18.5 southern-zone-latest.osm.pbf -o vizag.osm.pbf
docker run -t -v "$PWD:/data" osrm/osrm-backend osrm-extract -p /opt/foot.lua /data/vizag.osm.pbf
docker run -t -v "$PWD:/data" osrm/osrm-backend osrm-partition /data/vizag.osrm
docker run -t -v "$PWD:/data" osrm/osrm-backend osrm-customize /data/vizag.osrm
docker run -t -p 5000:5000 -v "$PWD:/data" osrm/osrm-backend osrm-routed --algorithm mld /data/vizag.osrm
```

"Safer" routing = OSRM alternatives re-ranked by the safety score along each route (packages/core
`computeScore` sampled every 100 m). Respect the OSM tile and data usage policies; no bulk scraping.
