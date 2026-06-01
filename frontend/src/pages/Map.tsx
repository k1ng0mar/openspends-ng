import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { api, stateName } from '../lib/api';

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

interface ProjectPoint {
  id: number;
  name: string;
  title?: string;
  state_id: number;
  latitude: number;
  longitude: number;
  amount: number;
  budget_allocated?: number;
  spent?: number;
  mda_name?: string;
  status?: string;
}

export default function MapPage() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const [loading, setLoading] = useState(true);
  const [mappedCount, setMappedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showLegend, setShowLegend] = useState(true);

  useEffect(() => {
    if (map.current) return;

    map.current = new mapboxgl.Map({
      container: mapContainer.current!,
      style: 'mapbox://styles/mapbox/light-v11',
      center: [8.6753, 9.0820],
      zoom: 5.5,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), 'top-right');
    map.current.addControl(new mapboxgl.ScaleControl({ unit: 'metric' }), 'bottom-right');

    map.current.on('load', async () => {
      try {
        // Also handle errors from the map itself
        map.current?.on('error', (e: any) => {
          console.error('Map error:', e.error?.message || e);
          setError('Map failed to load. Check your connection or Mapbox token.');
          setLoading(false);
        });

        const { data } = await api.get('/projects', {
          params: { has_location: true, page_size: 100 },
        });
        const projectData: ProjectPoint[] = (data || []).filter(
          (p: any) => typeof p === 'object' && p.latitude && p.longitude
        );
        setMappedCount(projectData.length);

        if (projectData.length === 0) {
          setLoading(false);
          return;
        }

        projectData.forEach((p: ProjectPoint) => {
          const isComplete = p.status === 'completed' || p.status === 'complete';
          const color = isComplete ? '#2D5D40' : '#8C2929';

          const el = document.createElement('div');
          el.style.width = '10px';
          el.style.height = '10px';
          el.style.backgroundColor = color;
          el.style.border = '1px solid #111111';
          el.style.borderRadius = '0';
          el.style.cursor = 'pointer';

          const popup = new mapboxgl.Popup({ offset: 25, closeButton: true }).setHTML(`
            <div style="font-family:'IBM Plex Mono',monospace;font-size:11px;padding:4px;">
              <div style="font-weight:600;margin-bottom:4px;font-size:13px;">${p.title || p.name || `Project ${p.id}`}</div>
              <div>${stateName(p.state_id)} ${p.mda_name ? '· ' + p.mda_name : ''}</div>
              <div style="margin-top:4px;">₦${((p.spent || p.amount || 0) / 1e9).toFixed(1)}B</div>
              <div style="color:${isComplete ? '#2D5D40' : '#8C2929'}">${isComplete ? 'COMPLETED' : 'INCOMPLETE'}</div>
            </div>
          `);

          new mapboxgl.Marker({ element: el })
            .setLngLat([p.longitude, p.latitude])
            .setPopup(popup)
            .addTo(map.current!);
        });
      } catch (err) {
        console.error('Failed to load map data:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => map.current?.remove();
  }, []);

  return (
    <div className="absolute inset-0 bg-cream-page pointer-events-none">
      {/* Full-screen map */}
      <div ref={mapContainer} className="absolute inset-0 pointer-events-auto" />

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 z-10 bg-cream-page flex items-center justify-center pointer-events-auto">
          <div className="text-center border border-ink-deep p-6 bg-ivory-surface">
            <div className="font-masthead text-xl text-ink-deep">Loading spatial data...</div>
            <div className="text-data-sm text-ink-muted mt-2">Fetching project coordinates</div>
          </div>
        </div>
      )}

      {/* Top-left overlay: count */}
      {!loading && !error && (
        <div className="absolute top-4 left-4 z-10 pointer-events-auto">
          <div className="border border-ink-deep bg-ivory-surface px-4 py-2">
            <div className="text-data-sm text-ink-deep font-mono">
              {mappedCount > 0
                ? `${mappedCount} projects mapped`
                : 'No geolocated projects found'}
            </div>
          </div>
        </div>
      )}

      {/* Error overlay */}
      {error && (
        <div className="absolute inset-0 z-10 bg-cream-page flex items-center justify-center pointer-events-auto">
          <div className="text-center border border-ink-deep p-6 bg-ivory-surface max-w-md">
            <div className="font-masthead text-xl text-oxblood mb-2">Map Error</div>
            <div className="text-data-sm text-ink-muted">{error}</div>
          </div>
        </div>
      )}

      {/* Top-right overlay: legend toggle */}
      {!loading && (
        <div className="absolute top-4 right-4 z-10 flex gap-2 pointer-events-auto">
          <button
            onClick={() => setShowLegend(!showLegend)}
            className="border border-ink-deep bg-ivory-surface px-3 py-2 text-nav-label text-ink-deep hover:bg-selection transition-colors"
          >
            {showLegend ? 'HIDE LEGEND' : 'LEGEND'}
          </button>
        </div>
      )}

      {/* Legend overlay (bottom-left) */}
      {!loading && !error && showLegend && (
        <div className="absolute bottom-6 left-4 z-10 border border-ink-deep bg-ivory-surface px-4 py-3 pointer-events-auto">
          <div className="flex gap-4 text-data-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-forest border border-ink-deep" />
              <span className="text-ink-deep">Completed</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-oxblood border border-ink-deep" />
              <span className="text-ink-deep">Incomplete</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
