import mapboxgl from 'mapbox-gl';
import { stateName } from './api';

const token = import.meta.env.VITE_MAPBOX_TOKEN || '';
mapboxgl.accessToken = token;

export const mapbox = mapboxgl;

export const hasMapboxToken = token.length > 0;

export function createMap(container: HTMLDivElement, options: { style: string }) {
  if (!hasMapboxToken) {
    throw new Error('Mapbox token missing');
  }
  return new mapboxgl.Map({
    container,
    style: options.style,
    center: [8.6753, 9.0820], // Nigeria center
    zoom: 5.5,
  });
}

export function addProjectMarkers(map: mapboxgl.Map, projects: any[], onProjectClick?: (p: any) => void) {
  return projects.map(p => {
    // Determine status color (civic green palette)
    const isOverUtilized = (p.spent || p.amount || 0) > (p.budget_allocated || 0) * 1.1;
    const markerColor = isOverUtilized ? '#B3372B' : '#007A54'; // status red or green

    const el = document.createElement('div');
    el.style.width = '10px';
    el.style.height = '10px';
    el.style.backgroundColor = markerColor;
    el.style.border = '1px solid #FFFFFF';
    el.style.borderRadius = '3px';
    el.style.cursor = 'pointer';
    el.style.position = 'absolute';
    el.style.top = '0';
    el.style.left = '0';

    const marker = new mapboxgl.Marker(el)
      .setLngLat([p.longitude, p.latitude])
      .setPopup(
        new mapboxgl.Popup({ offset: 25, className: 'openspends-popup' }).setHTML(`
          <div style="padding: 12px; font-family: 'Archivo', system-ui, sans-serif; color: #222E2A; background: #FFFFFF; border: 1px solid #DCE3DF; border-radius: 8px; max-width: 260px;">
            <div style="font-size: 11px; font-weight: 500; color: #5A6B64; margin-bottom: 4px;">
              ${p.mda_name || 'MDA'}
            </div>
            <h3 style="margin: 0; font-family: 'Archivo', system-ui, sans-serif; font-weight: 700; font-size: 15px; color: #15201C;">
              ${p.title || p.name || 'Unnamed project'}
            </h3>
            <p style="margin: 4px 0; font-size: 12px; color: #5A6B64;">
              ${stateName(p.state_id)}
            </p>
            <div style="margin-top: 8px; font-family: 'Archivo', system-ui, sans-serif; font-size: 14px; font-weight: 700; color: #15201C; font-variant-numeric: tabular-nums;">
              ₦${(p.spent || p.amount || 0).toLocaleString()}
            </div>
            <div style="font-size: 11px; font-weight: 600; color: ${isOverUtilized ? '#B3372B' : '#007A54'}; margin-top: 4px;">
              ${isOverUtilized ? 'Over budget' : 'On track'}
            </div>
          </div>
        `)
      )
      .addTo(map);

    marker.getElement().addEventListener('click', () => onProjectClick?.(p));
    
    return marker;
  });
}

export function flyToState(map: mapboxgl.Map, state: string) {
  const stateCoords: Record<string, [number, number]> = {
    'Lagos': [3.3792, 6.5244],
    'Kano': [8.5174, 12.0022],
    'Rivers': [6.8456, 4.8156],
    'Kaduna': [7.4300, 10.5105],
    'Oyo': [3.9470, 7.4500],
    'FCT': [7.3986, 9.0765],
    'Katsina': [7.6000, 12.9833],
    'Borno': [13.1500, 11.8333],
    'Delta': [6.2000, 5.7500],
    'Akwa Ibom': [7.9000, 4.9500],
  };

  const coords = stateCoords[state] || [8.6753, 9.0820];
  map.flyTo({ center: coords, zoom: 8, essential: true, duration: 1200 });
}
