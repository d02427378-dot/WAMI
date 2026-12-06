import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, AppState, Keyboard, Modal, Pressable, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, View
} from "react-native";
import { WebView } from "react-native-webview";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as Speech from "expo-speech";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

const BG_TASK = "WAMI_LOCATION_TRACKING";
const KEYS = {
  session: "wami.v2.session",
  trips: "wami.v2.trips",
  reports: "wami.v2.reports",
  settings: "wami.v2.settings",
  autoState: "wami.v2.autoState"
};
const COLORS = {
  bg: "#0B1420", panel: "#111F2D", card: "#172A3B", card2: "#1D3447",
  line: "#284358", cyan: "#16C8F3", mint: "#54E3B0", white: "#F4F8FB",
  muted: "#92A8B8", orange: "#FFBD59", red: "#FF687D", purple: "#9E8CFF"
};
const EXTRA = Constants.expoConfig?.extra || {};
const SUPABASE_URL = String(EXTRA.supabaseUrl || "").startsWith("http") ? EXTRA.supabaseUrl : "";
const SUPABASE_KEY = String(EXTRA.supabaseAnonKey || "").startsWith("ey") ? EXTRA.supabaseAnonKey : "";
const TILE_URL = String(EXTRA.mapTileUrl || "").startsWith("http") ? EXTRA.mapTileUrl : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const DEFAULT_SETTINGS = {
  voice: true, speedAlert: true, autoRecord: false, batteryPercent: "", fullRangeKm: "", maxSpeed: 45,
  units: "km"
};
const REPORT_TYPES = [
  { id: "danger", label: "Danger", icon: "⚠", color: COLORS.orange, ttl: 3 },
  { id: "accident", label: "Accident", icon: "✚", color: COLORS.red, ttl: 3 },
  { id: "works", label: "Travaux", icon: "⚒", color: COLORS.orange, ttl: 24 },
  { id: "traffic", label: "Ralentissement", icon: "≋", color: COLORS.cyan, ttl: 2 },
  { id: "closed", label: "Route fermée", icon: "⊘", color: COLORS.red, ttl: 12 },
  { id: "police", label: "Contrôle / présence", icon: "●", color: COLORS.purple, ttl: 2 }
];

const MAP_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
*{box-sizing:border-box}html,body,#map{height:100%;width:100%;margin:0;background:#0b1420}
.leaflet-container{font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#0b1420}
.leaflet-control-attribution{font-size:9px!important;background:rgba(11,20,32,.78)!important;color:#b9c9d4!important}
.leaflet-control-attribution a{color:#16c8f3!important}
.leaflet-control-zoom a{background:#172a3b!important;color:#f4f8fb!important;border-color:#284358!important}
.me-dot{height:20px;width:20px;border-radius:50%;background:#16c8f3;border:4px solid #fff;box-shadow:0 0 0 9px rgba(22,200,243,.22),0 2px 8px #000}
.report-dot{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#0b1420;font-weight:900;border:2px solid #fff;box-shadow:0 3px 12px #0008;font-size:15px}
.destination-dot{width:17px;height:17px;border-radius:50%;background:#54e3b0;border:4px solid #fff;box-shadow:0 0 0 5px #54e3b055}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map=L.map('map',{zoomControl:false,preferCanvas:true}).setView([48.8566,2.3522],13);
L.control.zoom({position:'bottomright'}).addTo(map);
const tileUrl=__TILE_URL__;
L.tileLayer(tileUrl,{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);
let me=null,routeLayer=null,destMarker=null,reportLayer=L.layerGroup().addTo(map),routeLine=[];
function tell(o){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(o))}
function setMe(lat,lon,center){const p=[lat,lon];if(!me){me=L.marker(p,{icon:L.divIcon({className:'',html:'<div class="me-dot"></div>',iconSize:[20,20],iconAnchor:[10,10]})}).addTo(map)}else me.setLatLng(p);if(center)map.setView(p,16)}
function setRoute(coords){if(routeLayer)map.removeLayer(routeLayer);if(destMarker)map.removeLayer(destMarker);routeLine=coords;routeLayer=L.polyline(coords,{color:'#16c8f3',weight:6,opacity:.95,lineCap:'round'}).addTo(map);if(coords.length){destMarker=L.marker(coords[coords.length-1],{icon:L.divIcon({className:'',html:'<div class="destination-dot"></div>',iconSize:[17,17],iconAnchor:[8,8]})}).addTo(map);map.fitBounds(routeLayer.getBounds(),{padding:[35,35]})}}
function setReports(items){reportLayer.clearLayers();(items||[]).forEach(r=>{const palette={danger:'#ffbd59',accident:'#ff687d',works:'#ffbd59',traffic:'#16c8f3',closed:'#ff687d',police:'#9e8cff'};const glyph={danger:'!',accident:'+',works:'W',traffic:'≋',closed:'×',police:'•'};L.marker([r.lat,r.lon],{icon:L.divIcon({className:'',html:'<div class="report-dot" style="background:'+(palette[r.kind]||'#16c8f3')+'">'+(glyph[r.kind]||'•')+'</div>',iconSize:[30,30],iconAnchor:[15,15]})}).bindPopup('<b>'+(r.label||r.kind)+'</b><br>'+new Date(r.createdAt).toLocaleString('fr-FR')).addTo(reportLayer)})}
function receive(o){if(o.type==='position')setMe(o.lat,o.lon,o.center);if(o.type==='route')setRoute(o.coords);if(o.type==='clearRoute'){if(routeLayer)map.removeLayer(routeLayer);if(destMarker)map.removeLayer(destMarker)}if(o.type==='reports')setReports(o.items);if(o.type==='center'&&me)map.setView(me.getLatLng(),16)}
map.on('click',e=>tell({type:'mapTap',lat:e.latlng.lat,lon:e.latlng.lng}));
tell({type:'ready'});
document.addEventListener('message',e=>{try{receive(JSON.parse(e.data))}catch(_){}});
window.addEventListener('message',e=>{try{receive(JSON.parse(e.data))}catch(_){}});
</script></body></html>`.replace("__TILE_URL__", JSON.stringify(TILE_URL));

const fmtDistance = meters => {
  const km = meters / 1000;
  return km >= 1 ? `${km.toFixed(2).replace(".", ",")} km` : `${Math.round(meters)} m`;
};
const fmtDuration = sec => {
  const m = Math.max(1, Math.round(sec / 60));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};
const haversine = (a, b) => {
  const R = 6371000, rad = n => n * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
const safeJson = async (key, fallback) => {
  try { const raw = await AsyncStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch { return fallback; }
};
const saveJson = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value));

async function applyLocationBatch(locations) {
  const settings = await safeJson(KEYS.settings, DEFAULT_SETTINGS);
  let session = await safeJson(KEYS.session, null);
  let autoState = await safeJson(KEYS.autoState, { movingCount: 0, firstMoving: null, stationarySince: null });
  for (const item of locations || []) {
    const c = item.coords || {};
    if (typeof c.latitude !== "number" || typeof c.longitude !== "number") continue;
    if (c.accuracy != null && c.accuracy > 65) continue;
    const current = { latitude: c.latitude, longitude: c.longitude, timestamp: item.timestamp || Date.now() };
    const speedKmh = typeof c.speed === "number" && c.speed >= 0 ? c.speed * 3.6 : 0;

    // Opt-in automatic trip detection: three consecutive fixes above 8 km/h.
    if (!session?.active && settings.autoRecord) {
      if (speedKmh >= 8) {
        autoState.movingCount = (autoState.movingCount || 0) + 1;
        autoState.firstMoving = autoState.firstMoving || current;
        if (autoState.movingCount >= 3) {
          session = {
            active: true, auto: true, startedAt: autoState.firstMoving.timestamp,
            distanceMeters: 0, maxSpeedKmh: speedKmh, speedKmh,
            lastPosition: autoState.firstMoving, updatedAt: current.timestamp
          };
        }
      } else {
        autoState.movingCount = 0;
        autoState.firstMoving = null;
      }
    }

    if (session?.active) {
      if (session.lastPosition) {
        const d = haversine(session.lastPosition, current);
        const elapsed = Math.max(1, (current.timestamp - session.lastPosition.timestamp) / 1000);
        const inferredSpeed = d / elapsed;
        if (d >= 3 && d <= 350 && inferredSpeed <= 45) session.distanceMeters += d;
      }
      session.speedKmh = speedKmh;
      session.maxSpeedKmh = Math.max(session.maxSpeedKmh || 0, speedKmh);
      session.lastPosition = current;
      session.updatedAt = current.timestamp;

      // End an automatic trip after 3 minutes of near-stationary GPS fixes.
      if (session.auto && settings.autoRecord && speedKmh < 3) {
        autoState.stationarySince = autoState.stationarySince || current.timestamp;
        if (current.timestamp - autoState.stationarySince >= 180000) {
          const entry = {
            id: `auto-${current.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
            startedAt: session.startedAt, endedAt: current.timestamp,
            distanceMeters: Math.round(session.distanceMeters || 0),
            maxSpeedKmh: Math.round(session.maxSpeedKmh || 0),
            durationSeconds: Math.max(0, Math.round((current.timestamp - session.startedAt) / 1000)),
            automatic: true
          };
          const previous = await safeJson(KEYS.trips, []);
          await saveJson(KEYS.trips, [entry, ...previous].slice(0, 100));
          session = null;
          autoState = { movingCount: 0, firstMoving: null, stationarySince: null };
        }
      } else {
        autoState.stationarySince = null;
      }
    }
  }
  if (session?.active) await saveJson(KEYS.session, session);
  else await AsyncStorage.removeItem(KEYS.session);
  await saveJson(KEYS.autoState, autoState);
}
TaskManager.defineTask(BG_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = data?.locations || [];
  if (locations.length) await applyLocationBatch(locations);
});

async function fetchCommunityReports() {
  if (!SUPABASE_URL || !SUPABASE_KEY) return [];
  const url = `${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/wami_reports?select=id,kind,label,latitude,longitude,created_at,expires_at&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&order=created_at.desc&limit=150`;
  const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error(`Signalements (${r.status})`);
  const data = await r.json();
  return data.map(x => ({ id: x.id, kind: x.kind, label: x.label || x.kind, lat: x.latitude, lon: x.longitude, createdAt: x.created_at }));
}
async function publishCommunityReport(report) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return false;
  const expires = new Date(Date.now() + report.ttlHours * 3600000).toISOString();
  const url = `${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/wami_reports`;
  const r = await fetch(url, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ kind: report.kind, label: report.label, latitude: report.lat, longitude: report.lon, expires_at: expires })
  });
  if (!r.ok) throw new Error(`Publication impossible (${r.status})`);
  return true;
}

function ActionButton({ title, onPress, variant = "primary", disabled = false, compact = false }) {
  return <Pressable onPress={onPress} disabled={disabled} style={[styles.actionButton, variant === "secondary" && styles.secondaryButton, variant === "danger" && styles.dangerButton, compact && styles.compactButton, disabled && { opacity: 0.45 }]}>
    <Text style={[styles.actionText, variant === "secondary" && { color: COLORS.white }, compact && { fontSize: 11 }]}>{title}</Text>
  </Pressable>;
}
function Metric({ label, value, accent = COLORS.white, small = false }) {
  return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text style={[styles.metricValue, { color: accent }, small && { fontSize: 20 }]}>{value}</Text></View>;
}
function SectionTitle({ title, right }) {
  return <View style={styles.sectionTitleRow}><Text style={styles.sectionTitle}>{title}</Text>{right}</View>;
}
function TabButton({ icon, label, active, onPress }) {
  return <Pressable onPress={onPress} style={styles.tabButton}>
    <Text style={[styles.tabIcon, active && { color: COLORS.cyan }]}>{icon}</Text>
    <Text style={[styles.tabLabel, active && { color: COLORS.white }]}>{label}</Text>
    {active && <View style={styles.tabActive} />}
  </Pressable>;
}

export default function App() {
  const mapRef = useRef(null);
  const watchRef = useRef(null);
  const alertShownRef = useRef(false);
  const lastGeocodeRef = useRef(0);

  const [tab, setTab] = useState("map");
  const [location, setLocation] = useState(null);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [session, setSession] = useState(null);
  const [trips, setTrips] = useState([]);
  const [reports, setReports] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [destination, setDestination] = useState("");
  const [route, setRoute] = useState(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeMessage, setRouteMessage] = useState("");
  const [reportModal, setReportModal] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [permissionLabel, setPermissionLabel] = useState("GPS non activé");
  const [mapReady, setMapReady] = useState(false);
  const [batteryInput, setBatteryInput] = useState("");
  const [rangeInput, setRangeInput] = useState("");

  const sendMap = useCallback((payload) => {
    mapRef.current?.postMessage(JSON.stringify(payload));
  }, []);

  const refreshSession = useCallback(async () => {
    const s = await safeJson(KEYS.session, null);
    setSession(s?.active ? s : null);
    if (s?.speedKmh != null) setSpeedKmh(s.speedKmh);
  }, []);

  const refreshAll = useCallback(async () => {
    const [savedTrips, savedReports, savedSettings] = await Promise.all([
      safeJson(KEYS.trips, []), safeJson(KEYS.reports, []), safeJson(KEYS.settings, DEFAULT_SETTINGS)
    ]);
    setTrips(savedTrips);
    setReports(savedReports.filter(r => !r.expiresAt || r.expiresAt > Date.now()));
    const merged = { ...DEFAULT_SETTINGS, ...savedSettings };
    setSettings(merged);
    setBatteryInput(String(merged.batteryPercent ?? ""));
    setRangeInput(String(merged.fullRangeKm ?? ""));
    await refreshSession();
    if (merged.autoRecord) {
      const permission = await Location.getBackgroundPermissionsAsync().catch(() => ({ status: "denied" }));
      if (permission.status === "granted") {
        const running = await Location.hasStartedLocationUpdatesAsync(BG_TASK).catch(() => false);
        if (!running) await Location.startLocationUpdatesAsync(BG_TASK, {
          accuracy: Location.Accuracy.BestForNavigation, timeInterval: 3000, distanceInterval: 5,
          pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
          deferredUpdatesInterval: 5000, deferredUpdatesDistance: 10
        }).catch(() => {});
      }
    }
  }, [refreshSession]);

  useEffect(() => { refreshAll(); }, [refreshAll]);

  useEffect(() => {
    locate(true);
  }, [locate]);

  useEffect(() => {
    const timer = setInterval(async () => {
      await refreshSession();
      const refreshedTrips = await safeJson(KEYS.trips, []);
      setTrips(refreshedTrips);
      if (AppState.currentState === "active") {
        const s = await safeJson(KEYS.session, null);
        if (s?.active && s.lastPosition) {
          const p = s.lastPosition;
          setLocation({ latitude: p.latitude, longitude: p.longitude });
          sendMap({ type: "position", lat: p.latitude, lon: p.longitude });
        }
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [refreshSession, sendMap]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", async state => {
      if (state === "active") {
        await refreshSession();
        const active = await Location.hasStartedLocationUpdatesAsync(BG_TASK).catch(() => false);
        if (active) setPermissionLabel("GPS arrière-plan actif");
      }
    });
    return () => sub.remove();
  }, [refreshSession]);

  useEffect(() => {
    if (mapReady && location) sendMap({ type: "position", lat: location.latitude, lon: location.longitude, center: true });
  }, [mapReady, location, sendMap]);

  useEffect(() => {
    if (mapReady) sendMap({ type: "reports", items: reports });
  }, [mapReady, reports, sendMap]);

  useEffect(() => {
    if (!SUPABASE_URL || !SUPABASE_KEY) return;
    let cancelled = false;
    (async () => {
      try {
        const remote = await fetchCommunityReports();
        if (cancelled) return;
        const local = await safeJson(KEYS.reports, []);
        const merged = [...remote, ...local].filter((r, i, a) => a.findIndex(x => x.id === r.id) === i);
        setReports(merged);
        setBackendOnline(true);
      } catch {
        setBackendOnline(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const locate = useCallback(async (center = true) => {
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.status !== "granted") {
        setPermissionLabel("Autorisation GPS refusée");
        Alert.alert("Localisation nécessaire", "Autorise la localisation dans Réglages pour utiliser la carte et mesurer tes trajets.");
        return null;
      }
      const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = result.coords;
      const next = { latitude: c.latitude, longitude: c.longitude };
      setLocation(next);
      setSpeedKmh(c.speed > 0 ? c.speed * 3.6 : 0);
      setPermissionLabel("GPS prêt");
      sendMap({ type: "position", lat: c.latitude, lon: c.longitude, center });
      return c;
    } catch (e) {
      Alert.alert("GPS indisponible", "Impossible de récupérer ta position. Vérifie le GPS et réessaie.");
      return null;
    }
  }, [sendMap]);

  const processForegroundLocation = useCallback(async loc => {
    const c = loc.coords;
    setLocation({ latitude: c.latitude, longitude: c.longitude });
    const kmh = c.speed >= 0 ? c.speed * 3.6 : 0;
    setSpeedKmh(kmh);
    sendMap({ type: "position", lat: c.latitude, lon: c.longitude });
    await applyLocationBatch([loc]);
    await refreshSession();
    if (settings.speedAlert && kmh > 47 && !alertShownRef.current) {
      alertShownRef.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    if (kmh < 43) alertShownRef.current = false;
  }, [refreshSession, sendMap, settings.speedAlert]);

  const startTrip = useCallback(async () => {
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.status !== "granted") {
      Alert.alert("Autorisation nécessaire", "WAMI doit accéder au GPS pour mesurer le trajet.");
      return;
    }
    const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.BestForNavigation });
    const first = {
      latitude: current.coords.latitude, longitude: current.coords.longitude,
      timestamp: current.timestamp || Date.now()
    };
    const newSession = {
      active: true, startedAt: Date.now(), distanceMeters: 0, maxSpeedKmh: 0,
      speedKmh: Math.max(0, (current.coords.speed || 0) * 3.6),
      lastPosition: first, updatedAt: Date.now()
    };
    await saveJson(KEYS.session, newSession);
    setSession(newSession);
    setSpeedKmh(newSession.speedKmh);
    let backgroundGranted = false;
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      backgroundGranted = bg.status === "granted";
    } catch {}
    try {
      if (backgroundGranted) {
        const already = await Location.hasStartedLocationUpdatesAsync(BG_TASK).catch(() => false);
        if (!already) {
          await Location.startLocationUpdatesAsync(BG_TASK, {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 3000, distanceInterval: 5, pausesUpdatesAutomatically: false,
            showsBackgroundLocationIndicator: true, deferredUpdatesInterval: 5000,
            deferredUpdatesDistance: 10
          });
        }
        setPermissionLabel("Suivi GPS en arrière-plan actif");
      } else {
        watchRef.current = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2500, distanceInterval: 4
        }, processForegroundLocation);
        setPermissionLabel("GPS actif · garder WAMI ouvert");
        Alert.alert("Suivi limité", "La localisation « Toujours » n’a pas été accordée. Le kilométrage sera mesuré tant que WAMI reste ouvert.");
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      watchRef.current = await Location.watchPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2500, distanceInterval: 4
      }, processForegroundLocation);
      setPermissionLabel("GPS actif · mode premier plan");
    }
  }, [processForegroundLocation]);

  const stopTrip = useCallback(async () => {
    watchRef.current?.remove?.();
    watchRef.current = null;
    const running = await Location.hasStartedLocationUpdatesAsync(BG_TASK).catch(() => false);
    if (running && !settings.autoRecord) await Location.stopLocationUpdatesAsync(BG_TASK).catch(() => {});
    const s = await safeJson(KEYS.session, null);
    if (s?.active) {
      const endedAt = Date.now();
      const entry = {
        id: `${endedAt}-${Math.random().toString(36).slice(2, 8)}`,
        startedAt: s.startedAt, endedAt, distanceMeters: Math.round(s.distanceMeters || 0),
        maxSpeedKmh: Math.round(s.maxSpeedKmh || 0), durationSeconds: Math.max(0, Math.round((endedAt - s.startedAt) / 1000))
      };
      const previous = await safeJson(KEYS.trips, []);
      const next = [entry, ...previous].slice(0, 100);
      await saveJson(KEYS.trips, next);
      await AsyncStorage.removeItem(KEYS.session);
      setTrips(next);
      setSession(null);
      setSpeedKmh(0);
      setPermissionLabel("Trajet enregistré");
      if (settings.voice) Speech.speak(`Trajet terminé. Distance estimée : ${fmtDistance(entry.distanceMeters)}.`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, [settings.voice]);

  const searchRoute = useCallback(async () => {
    const query = destination.trim();
    if (!query) { Alert.alert("Destination", "Saisis une adresse ou un lieu."); return; }
    Keyboard.dismiss();
    setRouteBusy(true);
    setRouteMessage("");
    try {
      const wait = Math.max(0, 1100 - (Date.now() - lastGeocodeRef.current));
      if (wait) await new Promise(resolve => setTimeout(resolve, wait));
      lastGeocodeRef.current = Date.now();
      const geocodeUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=fr&q=${encodeURIComponent(query)}`;
      const geoResponse = await fetch(geocodeUrl, { headers: { "Accept-Language": "fr", "User-Agent": "WAMI-iOS/2.0 (navigation app)" } });
      if (!geoResponse.ok) throw new Error("Le service de recherche est momentanément indisponible.");
      const found = await geoResponse.json();
      if (!found.length) throw new Error("Adresse introuvable. Essaie avec une ville ou un code postal.");
      const origin = location || await locate(false);
      if (!origin) throw new Error("Position GPS indisponible.");
      const place = found[0];
      const routeUrl = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${place.lon},${place.lat}?overview=full&geometries=geojson&steps=false`;
      const routeResponse = await fetch(routeUrl);
      if (!routeResponse.ok) throw new Error("Le calculateur d’itinéraire ne répond pas.");
      const routeData = await routeResponse.json();
      if (routeData.code !== "Ok" || !routeData.routes?.length) throw new Error("Aucun itinéraire trouvé.");
      const r = routeData.routes[0];
      const coords = r.geometry.coordinates.map(c => [c[1], c[0]]);
      const result = {
        name: place.display_name, distanceMeters: r.distance, durationSeconds: r.duration,
        coords, createdAt: Date.now()
      };
      setRoute(result);
      sendMap({ type: "route", coords });
      setRouteMessage("Aperçu calculé · itinéraire automobile non validé pour Citroën Ami.");
      if (settings.voice) Speech.speak("Aperçu de l’itinéraire calculé. Vérifie sa compatibilité avant de partir.");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch (e) {
      Alert.alert("Itinéraire indisponible", e.message || "Réessaie plus tard.");
    } finally { setRouteBusy(false); }
  }, [destination, location, locate, sendMap, settings.voice]);

  const clearRoute = () => {
    setRoute(null); setRouteMessage(""); sendMap({ type: "clearRoute" });
  };

  const createReport = async kind => {
    let current = location;
    if (!current) {
      const c = await locate(false);
      if (!c) return;
      current = { latitude: c.latitude, longitude: c.longitude };
    }
    const type = REPORT_TYPES.find(x => x.id === kind);
    const report = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind,
      label: type?.label || kind, lat: current.latitude, lon: current.longitude,
      createdAt: Date.now(), expiresAt: Date.now() + (type?.ttl || 3) * 3600000,
      ttlHours: type?.ttl || 3
    };
    const next = [report, ...(await safeJson(KEYS.reports, []))].slice(0, 150);
    await saveJson(KEYS.reports, next);
    setReports(next);
    setReportModal(false);
    setTab("reports");
    if (SUPABASE_URL && SUPABASE_KEY) {
      setReportBusy(true);
      try {
        await publishCommunityReport(report);
        setBackendOnline(true);
        Alert.alert("Signalement publié", "Le signalement est visible par les autres utilisateurs de ce projet.");
      } catch {
        Alert.alert("Enregistré sur cet iPhone", "La synchronisation communautaire a échoué. Le signalement reste enregistré localement.");
      } finally { setReportBusy(false); }
    } else {
      Alert.alert("Signalement enregistré", "Il est conservé sur cet iPhone. Pour le partager avec tous les utilisateurs, configure le serveur communautaire indiqué dans le guide.");
    }
  };

  const saveSettings = async patch => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await saveJson(KEYS.settings, next);
  };

  const setAutomaticRecording = async enabled => {
    if (!enabled) {
      await saveSettings({ autoRecord: false });
      await saveJson(KEYS.autoState, { movingCount: 0, firstMoving: null, stationarySince: null });
      const activeTrip = await safeJson(KEYS.session, null);
      if (activeTrip?.active && activeTrip.auto) {
        const endedAt = Date.now();
        const entry = {
          id: `auto-stop-${endedAt}`,
          startedAt: activeTrip.startedAt, endedAt,
          distanceMeters: Math.round(activeTrip.distanceMeters || 0),
          maxSpeedKmh: Math.round(activeTrip.maxSpeedKmh || 0),
          durationSeconds: Math.max(0, Math.round((endedAt - activeTrip.startedAt) / 1000)),
          automatic: true
        };
        const previous = await safeJson(KEYS.trips, []);
        const next = [entry, ...previous].slice(0, 100);
        await saveJson(KEYS.trips, next);
        await AsyncStorage.removeItem(KEYS.session);
        setTrips(next);
        setSession(null);
      }
      const remainingTrip = await safeJson(KEYS.session, null);
      const running = await Location.hasStartedLocationUpdatesAsync(BG_TASK).catch(() => false);
      if (running && !remainingTrip?.active) await Location.stopLocationUpdatesAsync(BG_TASK).catch(() => {});
      setPermissionLabel("Enregistrement automatique désactivé");
      return;
    }
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.status !== "granted") {
      Alert.alert("Localisation nécessaire", "Autorise la localisation pour activer l'enregistrement automatique.");
      return;
    }
    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.status !== "granted") {
      Alert.alert("Autorisation Toujours nécessaire", "Pour détecter automatiquement les trajets même lorsque WAMI est en arrière-plan, autorise la localisation « Toujours » dans les réglages iPhone.");
      return;
    }
    try {
      const already = await Location.hasStartedLocationUpdatesAsync(BG_TASK).catch(() => false);
      if (!already) await Location.startLocationUpdatesAsync(BG_TASK, {
        accuracy: Location.Accuracy.BestForNavigation, timeInterval: 3000, distanceInterval: 5,
        pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
        deferredUpdatesInterval: 5000, deferredUpdatesDistance: 10
      });
      await saveJson(KEYS.autoState, { movingCount: 0, firstMoving: null, stationarySince: null });
      await saveSettings({ autoRecord: true });
      setPermissionLabel("Détection automatique active");
    } catch (e) {
      Alert.alert("Activation impossible", "Le suivi GPS continu n'a pas pu démarrer sur cet iPhone.");
    }
  };

  const deleteTripHistory = () => Alert.alert("Effacer l’historique ?", "Tous les trajets enregistrés sur cet iPhone seront supprimés.", [
    { text: "Annuler", style: "cancel" },
    { text: "Effacer", style: "destructive", onPress: async () => { await saveJson(KEYS.trips, []); setTrips([]); } }
  ]);

  const totalMeters = useMemo(() => trips.reduce((sum, t) => sum + (t.distanceMeters || 0), 0), [trips]);
  const estimatedRange = useMemo(() => {
    const pct = Number(settings.batteryPercent), range = Number(settings.fullRangeKm);
    return Number.isFinite(pct) && Number.isFinite(range) && pct >= 0 && pct <= 100 && range > 0
      ? `${(range * pct / 100).toFixed(1).replace(".", ",")} km` : "À configurer";
  }, [settings]);
  const liveDistance = session?.distanceMeters || 0;

  const onMapMessage = event => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === "ready") setMapReady(true);
      if (msg.type === "mapTap") {
        // A map tap can be used as a report point after a later confirmation flow.
      }
    } catch {}
  };

  return <SafeAreaView style={styles.root}>
    <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
    <View style={styles.topbar}>
      <View>
        <Text style={styles.brand}>WAMI<Text style={{ color: COLORS.cyan }}>.</Text></Text>
        <Text style={styles.brandSub}>MOVE SMART · DRIVE LIGHT</Text>
      </View>
      <View style={styles.topRight}>
        <View style={[styles.connectionDot, { backgroundColor: location ? COLORS.mint : COLORS.orange }]} />
        <Text style={styles.connectionText}>{location ? "GPS PRÊT" : "GPS EN ATTENTE"}</Text>
      </View>
    </View>

    <View style={styles.content}>
      {tab === "map" && <View style={styles.mapScreen}>
        <View style={styles.mapWrap}>
          <WebView ref={mapRef} originWhitelist={["*"]} source={{ html: MAP_HTML }} onMessage={onMapMessage}
            javaScriptEnabled domStorageEnabled allowFileAccess style={styles.webview} />
          <Pressable style={styles.recenter} onPress={() => location ? sendMap({ type: "center" }) : locate(true)}>
            <Text style={styles.recenterText}>◎</Text>
          </Pressable>
          <View style={styles.mapBadge}><Text style={styles.mapBadgeText}>AMI MODE · 45 KM/H</Text></View>
          {route && <View style={styles.routeBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.routeName} numberOfLines={1}>{route.name.split(",").slice(0, 2).join(",")}</Text>
              <Text style={styles.routeMeta}>{fmtDistance(route.distanceMeters)}  ·  {fmtDuration(route.durationSeconds)}</Text>
            </View>
            <Pressable onPress={clearRoute}><Text style={styles.closeRoute}>×</Text></Pressable>
          </View>}
        </View>

        <View style={styles.bottomPanel}>
          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <Text style={styles.searchGlyph}>⌕</Text>
              <TextInput value={destination} onChangeText={setDestination} placeholder="Rechercher une destination" placeholderTextColor={COLORS.muted}
                style={styles.searchInput} returnKeyType="search" onSubmitEditing={searchRoute} />
            </View>
            <Pressable style={styles.searchButton} onPress={searchRoute} disabled={routeBusy}>
              {routeBusy ? <ActivityIndicator color={COLORS.bg} /> : <Text style={styles.searchButtonText}>GO</Text>}
            </Pressable>
          </View>
          {route && <Text style={styles.routeWarning}>⚠ Itinéraire automobile indicatif : compatibilité Citroën Ami non garantie.</Text>}
          <View style={styles.dashboardRow}>
            <View style={styles.distanceBox}>
              <Text style={styles.metricLabel}>{session ? "TRAJET EN COURS" : "DISTANCE DU TRAJET"}</Text>
              <Text style={styles.bigDistance}>{fmtDistance(liveDistance)}</Text>
              <Text style={styles.statusLine}>{session ? (session.auto ? "● TRAJET DÉTECTÉ AUTOMATIQUEMENT" : "● MESURE GPS ACTIVE") : permissionLabel}</Text>
            </View>
            <View style={styles.speedCircle}>
              <Text style={styles.speedValue}>{Math.round(speedKmh)}</Text>
              <Text style={styles.speedUnit}>KM/H</Text>
              <View style={styles.speedDivider} />
              <Text style={styles.speedMax}>MAX 45</Text>
            </View>
          </View>
          <View style={styles.actionRow}>
            <Pressable style={[styles.tripButton, session && styles.stopTripButton]} onPress={session ? stopTrip : startTrip}>
              <Text style={styles.tripButtonText}>{session ? "■  TERMINER LE TRAJET" : "▶  DÉMARRER LE TRAJET"}</Text>
            </Pressable>
            <Pressable style={styles.reportQuick} onPress={() => setReportModal(true)}>
              <Text style={styles.reportQuickIcon}>＋</Text><Text style={styles.reportQuickText}>ALERTE</Text>
            </Pressable>
          </View>
          <Text style={styles.mapFootnote}>Distance estimée par GPS · l’application doit rester autorisée à suivre la position.</Text>
        </View>
      </View>}

      {tab === "trips" && <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.pageEyebrow}>TON ACTIVITÉ</Text>
        <Text style={styles.pageTitle}>Mes trajets</Text>
        <View style={styles.statGrid}>
          <View style={styles.statCard}><Metric label="DISTANCE TOTALE" value={fmtDistance(totalMeters)} accent={COLORS.cyan} /></View>
          <View style={styles.statCard}><Metric label="TRAJETS" value={String(trips.length)} accent={COLORS.mint} /></View>
        </View>
        <View style={styles.statGrid}>
          <View style={styles.statCard}><Metric label="AUTONOMIE ESTIMÉE" value={estimatedRange} accent={COLORS.orange} small /></View>
          <View style={styles.statCard}><Metric label="VÉHICULE" value="AMI" accent={COLORS.white} /></View>
        </View>
        <SectionTitle title="HISTORIQUE" right={<Pressable onPress={deleteTripHistory}><Text style={styles.linkText}>EFFACER</Text></Pressable>} />
        {trips.length === 0 ? <EmptyState title="Aucun trajet pour le moment" subtitle="Démarre un trajet depuis la carte. WAMI enregistrera la distance GPS sur cet iPhone." /> :
          trips.map(t => <View key={t.id} style={styles.tripHistoryCard}>
            <View style={styles.historyIcon}><Text style={{ color: COLORS.cyan, fontSize: 19 }}>↗</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.historyDate}>{new Date(t.startedAt).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long" })}</Text>
              <Text style={styles.historyMeta}>{new Date(t.startedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · {fmtDuration(t.durationSeconds)}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.historyDistance}>{fmtDistance(t.distanceMeters)}</Text>
              <Text style={styles.historyMeta}>V.max {Math.round(t.maxSpeedKmh)} km/h</Text>
            </View>
          </View>)}
        <Text style={styles.smallNote}>Les distances proviennent du GPS du téléphone. Elles peuvent différer du compteur de la voiture.</Text>
      </ScrollView>}

      {tab === "reports" && <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.pageEyebrow}>LA COMMUNAUTÉ WAMI</Text>
        <Text style={styles.pageTitle}>Signalements</Text>
        <Text style={styles.pageSubtitle}>Préviens les autres conducteurs des événements sur la route.</Text>
        <ActionButton title="＋  NOUVEAU SIGNALEMENT" onPress={() => setReportModal(true)} />
        <View style={styles.backendStatus}>
          <View style={[styles.connectionDot, { backgroundColor: backendOnline ? COLORS.mint : COLORS.orange }]} />
          <Text style={styles.backendStatusText}>{backendOnline ? "Synchronisation communautaire active" : "Mode local · serveur communautaire non configuré"}</Text>
        </View>
        {reports.length === 0 ? <EmptyState title="Aucun signalement autour de toi" subtitle="Les signalements ajoutés sur cet iPhone apparaîtront ici." /> :
          reports.slice().sort((a,b) => b.createdAt - a.createdAt).map(r => {
            const type = REPORT_TYPES.find(x => x.id === r.kind);
            return <View key={r.id} style={styles.reportCard}>
              <View style={[styles.reportIconBox, { backgroundColor: `${type?.color || COLORS.cyan}22` }]}>
                <Text style={[styles.reportIconText, { color: type?.color || COLORS.cyan }]}>{type?.icon || "•"}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportTitle}>{r.label || type?.label}</Text>
                <Text style={styles.reportMeta}>{new Date(r.createdAt).toLocaleString("fr-FR")}</Text>
                <Text style={styles.reportMeta}>{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</Text>
              </View>
              <View style={styles.activePill}><Text style={styles.activePillText}>ACTIF</Text></View>
            </View>;
          })}
        <Text style={styles.smallNote}>Les signalements expirent automatiquement après quelques heures. Ne consulte pas l’écran en conduisant : arrête-toi dans un endroit sûr.</Text>
      </ScrollView>}

      {tab === "settings" && <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.pageEyebrow}>PERSONNALISATION</Text>
        <Text style={styles.pageTitle}>Réglages</Text>
        <View style={styles.settingsCard}>
          <Text style={styles.settingsHeading}>VÉHICULE</Text>
          <View style={styles.settingRow}><View><Text style={styles.settingName}>Citroën Ami</Text><Text style={styles.settingDescription}>Mode quadricycle léger · vitesse nominale 45 km/h</Text></View><View style={styles.vehicleBadge}>AMI</View></View>
          <View style={styles.settingSeparator} />
          <View style={styles.settingRow}><View style={{ flex: 1 }}><Text style={styles.settingName}>Enregistrement automatique</Text><Text style={styles.settingDescription}>Détecte un trajet après plusieurs points GPS en mouvement, puis le termine après 3 minutes à l’arrêt. Nécessite « Toujours ».</Text></View><Switch value={settings.autoRecord} onValueChange={setAutomaticRecording} trackColor={{ true: COLORS.cyan, false: COLORS.line }} thumbColor={COLORS.white} /></View>
          <View style={styles.settingSeparator} />
          <View style={styles.settingRow}><View style={{ flex: 1 }}><Text style={styles.settingName}>Alerte au-dessus de 45 km/h</Text><Text style={styles.settingDescription}>Alerte GPS approximative à partir de 47 km/h</Text></View><Switch value={settings.speedAlert} onValueChange={v => saveSettings({ speedAlert: v })} trackColor={{ true: COLORS.cyan, false: COLORS.line }} thumbColor={COLORS.white} /></View>
        </View>
        <View style={styles.settingsCard}>
          <Text style={styles.settingsHeading}>AUTONOMIE (ESTIMATION)</Text>
          <Text style={styles.settingDescription}>Renseigne les valeurs de ton véhicule. WAMI calcule une estimation simple, pas une mesure de batterie.</Text>
          <Text style={styles.inputLabel}>Batterie restante (%)</Text>
          <TextInput value={batteryInput} onChangeText={setBatteryInput} onBlur={() => saveSettings({ batteryPercent: batteryInput })} keyboardType="numeric" placeholder="Ex. 70" placeholderTextColor={COLORS.muted} style={styles.settingsInput} />
          <Text style={styles.inputLabel}>Autonomie à 100 % (km)</Text>
          <TextInput value={rangeInput} onChangeText={setRangeInput} onBlur={() => saveSettings({ fullRangeKm: rangeInput })} keyboardType="numeric" placeholder="Renseigne ta valeur habituelle" placeholderTextColor={COLORS.muted} style={styles.settingsInput} />
          <View style={styles.rangeResult}><Text style={styles.rangeResultLabel}>AUTONOMIE ESTIMÉE</Text><Text style={styles.rangeResultValue}>{estimatedRange}</Text></View>
        </View>
        <View style={styles.settingsCard}>
          <Text style={styles.settingsHeading}>CONFORT</Text>
          <View style={styles.settingRow}><View><Text style={styles.settingName}>Annonces vocales</Text><Text style={styles.settingDescription}>Confirmation vocale de certains événements</Text></View><Switch value={settings.voice} onValueChange={v => saveSettings({ voice: v })} trackColor={{ true: COLORS.cyan, false: COLORS.line }} thumbColor={COLORS.white} /></View>
        </View>
        <View style={styles.settingsCard}>
          <Text style={styles.settingsHeading}>DONNÉES & CONFIDENTIALITÉ</Text>
          <Text style={styles.settingDescription}>Historique et préférences conservés localement. La position n’est utilisée qu’après autorisation et pendant les fonctions GPS demandées.</Text>
          <ActionButton title="EFFACER MES TRAJETS" variant="secondary" onPress={deleteTripHistory} compact />
          <Text style={styles.legalNote}>WAMI n’est pas affiliée à Citroën. Les cartes et estimations dépendent de services externes. Respecte le Code de la route et les panneaux.</Text>
        </View>
        <Text style={styles.versionText}>WAMI 2.0.0 · BUILD iOS</Text>
      </ScrollView>}
    </View>

    <View style={styles.tabBar}>
      <TabButton icon="⌖" label="CARTE" active={tab === "map"} onPress={() => setTab("map")} />
      <TabButton icon="↗" label="TRAJETS" active={tab === "trips"} onPress={() => setTab("trips")} />
      <TabButton icon="◉" label="ALERTES" active={tab === "reports"} onPress={() => setTab("reports")} />
      <TabButton icon="⚙" label="RÉGLAGES" active={tab === "settings"} onPress={() => setTab("settings")} />
    </View>

    <Modal visible={reportModal} transparent animationType="slide" onRequestClose={() => setReportModal(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}><View><Text style={styles.modalTitle}>Signaler un événement</Text><Text style={styles.modalSubtitle}>Ta position actuelle sera associée au signalement.</Text></View><Pressable onPress={() => setReportModal(false)}><Text style={styles.modalClose}>×</Text></Pressable></View>
          <View style={styles.reportGrid}>
            {REPORT_TYPES.map(type => <Pressable key={type.id} style={styles.reportChoice} onPress={() => createReport(type.id)}>
              <View style={[styles.reportChoiceIcon, { backgroundColor: `${type.color}20` }]}><Text style={{ color: type.color, fontSize: 20 }}>{type.icon}</Text></View>
              <Text style={styles.reportChoiceLabel}>{type.label}</Text>
            </Pressable>)}
          </View>
          {reportBusy && <ActivityIndicator color={COLORS.cyan} />}
          <Text style={styles.modalFootnote}>Envoie un signalement uniquement si tu es à l’arrêt et en sécurité.</Text>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

function EmptyState({ title, subtitle }) {
  return <View style={styles.emptyState}><Text style={styles.emptyIcon}>⌁</Text><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptySubtitle}>{subtitle}</Text></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  topbar: { height: 66, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#142536" },
  brand: { color: COLORS.white, fontSize: 27, fontWeight: "900", letterSpacing: 4 },
  brandSub: { color: COLORS.muted, fontSize: 8, letterSpacing: 1.8, marginTop: 1, fontWeight: "700" },
  topRight: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: COLORS.panel, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 },
  connectionDot: { height: 7, width: 7, borderRadius: 4 },
  connectionText: { color: COLORS.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.6 },
  content: { flex: 1 },
  mapScreen: { flex: 1 },
  mapWrap: { flex: 1, margin: 9, borderRadius: 18, overflow: "hidden", backgroundColor: "#101E2B" },
  webview: { flex: 1, backgroundColor: "#0B1420" },
  recenter: { position: "absolute", right: 12, bottom: 17, height: 43, width: 43, borderRadius: 15, backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line, alignItems: "center", justifyContent: "center" },
  recenterText: { color: COLORS.cyan, fontSize: 27, lineHeight: 31 },
  mapBadge: { position: "absolute", top: 12, left: 12, backgroundColor: "rgba(11,20,32,.92)", borderColor: COLORS.line, borderWidth: 1, borderRadius: 9, paddingVertical: 7, paddingHorizontal: 10 },
  mapBadgeText: { color: COLORS.mint, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 },
  routeBanner: { position: "absolute", top: 12, right: 12, left: 138, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(11,20,32,.95)", padding: 10, borderRadius: 11, borderWidth: 1, borderColor: COLORS.line },
  routeName: { color: COLORS.white, fontSize: 11, fontWeight: "800" },
  routeMeta: { color: COLORS.cyan, fontSize: 10, marginTop: 3, fontWeight: "700" },
  closeRoute: { color: COLORS.white, fontSize: 24, paddingLeft: 8 },
  bottomPanel: { backgroundColor: COLORS.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1, borderColor: COLORS.line },
  searchRow: { flexDirection: "row", gap: 8 },
  searchInputWrap: { flex: 1, height: 45, borderRadius: 12, backgroundColor: COLORS.card2, alignItems: "center", flexDirection: "row", paddingHorizontal: 12, borderWidth: 1, borderColor: "#29465B" },
  searchGlyph: { color: COLORS.cyan, fontSize: 23, marginRight: 7 },
  searchInput: { flex: 1, color: COLORS.white, fontSize: 13, paddingVertical: 0 },
  searchButton: { width: 53, height: 45, borderRadius: 12, backgroundColor: COLORS.cyan, alignItems: "center", justifyContent: "center" },
  searchButtonText: { color: COLORS.bg, fontSize: 13, fontWeight: "900", letterSpacing: 1 },
  routeWarning: { color: COLORS.orange, fontSize: 9, lineHeight: 13, marginTop: 7, fontWeight: "700" },
  dashboardRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10 },
  distanceBox: { flex: 1 },
  metric: { gap: 5 },
  metricLabel: { color: COLORS.muted, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  bigDistance: { color: COLORS.white, fontSize: 28, fontWeight: "900", letterSpacing: -0.5, marginTop: 2 },
  statusLine: { color: COLORS.mint, fontSize: 8, fontWeight: "800", letterSpacing: 0.65, marginTop: 1 },
  speedCircle: { height: 76, width: 76, borderWidth: 3, borderColor: COLORS.cyan, borderRadius: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#102435" },
  speedValue: { color: COLORS.white, fontSize: 25, fontWeight: "900", lineHeight: 27 },
  speedUnit: { color: COLORS.cyan, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  speedDivider: { height: 1, width: 29, backgroundColor: COLORS.line, marginVertical: 3 },
  speedMax: { color: COLORS.orange, fontSize: 7, fontWeight: "900", letterSpacing: 0.6 },
  actionRow: { flexDirection: "row", gap: 8 },
  tripButton: { flex: 1, height: 43, borderRadius: 12, backgroundColor: COLORS.mint, alignItems: "center", justifyContent: "center" },
  stopTripButton: { backgroundColor: COLORS.red },
  tripButtonText: { color: COLORS.bg, fontSize: 11, fontWeight: "900", letterSpacing: 0.5 },
  reportQuick: { height: 43, width: 83, borderRadius: 12, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.line, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 4 },
  reportQuickIcon: { color: COLORS.orange, fontSize: 18, fontWeight: "800" },
  reportQuickText: { color: COLORS.white, fontSize: 9, fontWeight: "900" },
  mapFootnote: { color: "#70899A", fontSize: 8, textAlign: "center", marginTop: 7 },
  page: { padding: 19, paddingBottom: 35, gap: 13 },
  pageEyebrow: { color: COLORS.cyan, fontSize: 9, fontWeight: "900", letterSpacing: 1.8, marginBottom: -8 },
  pageTitle: { color: COLORS.white, fontSize: 28, fontWeight: "900", letterSpacing: -0.6 },
  pageSubtitle: { color: COLORS.muted, fontSize: 13, lineHeight: 19, marginTop: -7 },
  statGrid: { flexDirection: "row", gap: 10 },
  statCard: { flex: 1, backgroundColor: COLORS.panel, borderRadius: 16, padding: 15, borderColor: COLORS.line, borderWidth: 1, minHeight: 88, justifyContent: "center" },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  sectionTitle: { color: COLORS.white, fontWeight: "900", fontSize: 11, letterSpacing: 1.1 },
  linkText: { color: COLORS.cyan, fontSize: 10, fontWeight: "900" },
  tripHistoryCard: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: COLORS.panel, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: COLORS.line },
  historyIcon: { height: 38, width: 38, borderRadius: 12, backgroundColor: "#16C8F31A", alignItems: "center", justifyContent: "center" },
  historyDate: { color: COLORS.white, fontSize: 12, fontWeight: "800", textTransform: "capitalize" },
  historyMeta: { color: COLORS.muted, fontSize: 9, marginTop: 3 },
  historyDistance: { color: COLORS.mint, fontSize: 16, fontWeight: "900" },
  smallNote: { color: "#7D93A2", fontSize: 10, lineHeight: 15, marginTop: 6 },
  actionButton: { minHeight: 46, backgroundColor: COLORS.mint, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  actionText: { color: COLORS.bg, fontSize: 12, fontWeight: "900", letterSpacing: 0.6 },
  secondaryButton: { backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.line },
  dangerButton: { backgroundColor: COLORS.red },
  compactButton: { minHeight: 38, alignSelf: "flex-start", marginTop: 12 },
  backendStatus: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: COLORS.panel, borderRadius: 10, borderWidth: 1, borderColor: COLORS.line },
  backendStatusText: { color: COLORS.muted, fontSize: 10, flex: 1 },
  reportCard: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line, padding: 12, borderRadius: 14 },
  reportIconBox: { height: 41, width: 41, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  reportIconText: { fontSize: 20, fontWeight: "900" },
  reportTitle: { color: COLORS.white, fontSize: 12, fontWeight: "900" },
  reportMeta: { color: COLORS.muted, fontSize: 9, marginTop: 3 },
  activePill: { backgroundColor: "#54E3B01C", borderRadius: 20, paddingVertical: 5, paddingHorizontal: 8 },
  activePillText: { color: COLORS.mint, fontWeight: "900", fontSize: 8 },
  emptyState: { backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line, borderRadius: 16, alignItems: "center", padding: 25, marginTop: 4 },
  emptyIcon: { color: COLORS.cyan, fontSize: 35, marginBottom: 5 },
  emptyTitle: { color: COLORS.white, fontWeight: "900", fontSize: 13, textAlign: "center" },
  emptySubtitle: { color: COLORS.muted, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 7 },
  settingsCard: { backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line, borderRadius: 16, padding: 15, gap: 12 },
  settingsHeading: { color: COLORS.cyan, fontSize: 9, fontWeight: "900", letterSpacing: 1.4 },
  settingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  settingName: { color: COLORS.white, fontWeight: "800", fontSize: 12 },
  settingDescription: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  settingSeparator: { height: 1, backgroundColor: COLORS.line },
  vehicleBadge: { backgroundColor: "#16C8F322", borderRadius: 9, color: COLORS.cyan, paddingHorizontal: 10, paddingVertical: 7, fontSize: 11, fontWeight: "900", overflow: "hidden" },
  inputLabel: { color: COLORS.muted, fontSize: 10, fontWeight: "800", marginTop: 3 },
  settingsInput: { minHeight: 43, borderRadius: 10, backgroundColor: COLORS.card2, borderWidth: 1, borderColor: COLORS.line, color: COLORS.white, paddingHorizontal: 12, fontSize: 13 },
  rangeResult: { backgroundColor: "#54E3B014", borderRadius: 10, padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rangeResultLabel: { color: COLORS.mint, fontSize: 9, fontWeight: "900" },
  rangeResultValue: { color: COLORS.white, fontSize: 16, fontWeight: "900" },
  legalNote: { color: "#7D93A2", fontSize: 9, lineHeight: 14, marginTop: 12 },
  versionText: { color: "#526A7B", textAlign: "center", fontSize: 9, letterSpacing: 1, marginVertical: 8 },
  tabBar: { height: 63, backgroundColor: COLORS.panel, borderTopWidth: 1, borderTopColor: COLORS.line, flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingBottom: 3 },
  tabButton: { flex: 1, height: 58, alignItems: "center", justifyContent: "center", gap: 2, position: "relative" },
  tabIcon: { color: COLORS.muted, fontSize: 19, fontWeight: "800" },
  tabLabel: { color: COLORS.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.6 },
  tabActive: { position: "absolute", bottom: 0, width: 20, height: 2, backgroundColor: COLORS.cyan, borderRadius: 2 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,.62)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: COLORS.panel, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, borderWidth: 1, borderColor: COLORS.line },
  modalHandle: { width: 38, height: 4, backgroundColor: COLORS.line, borderRadius: 2, alignSelf: "center", marginBottom: 17 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 },
  modalTitle: { color: COLORS.white, fontSize: 19, fontWeight: "900" },
  modalSubtitle: { color: COLORS.muted, fontSize: 10, marginTop: 4 },
  modalClose: { color: COLORS.muted, fontSize: 28, marginTop: -7 },
  reportGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10 },
  reportChoice: { width: "31%", minHeight: 92, borderRadius: 13, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.card, alignItems: "center", justifyContent: "center", gap: 7 },
  reportChoiceIcon: { height: 38, width: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  reportChoiceLabel: { color: COLORS.white, fontSize: 10, fontWeight: "800" },
  modalFootnote: { color: COLORS.orange, fontSize: 9, lineHeight: 14, marginTop: 16, textAlign: "center" }
});
