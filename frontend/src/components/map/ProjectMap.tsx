import { useEffect, useRef, useCallback, useState } from 'react'
import { createMap, addProjectMarkers, mapbox, hasMapboxToken } from '../../lib/mapbox'
import type { Project } from '../../lib/api'

interface ProjectMapProps {
  projects: Project[]
  showControls?: boolean
  selectedState?: string | null
  onProjectClick?: (project: { id: number; title: string }) => void
  onMapReady?: (map: any) => void
}

export default function ProjectMap({
  projects,
  showControls = true,
  selectedState,
  onProjectClick,
  onMapReady,
}: ProjectMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any | null>(null)
  const markersRef = useRef<any[]>([])
  const [styleLoaded, setStyleLoaded] = useState(false)
  const [mapUnavailable, setMapUnavailable] = useState(false)

  // Initialize the map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    try {
      const map = createMap(containerRef.current, {
        style: 'mapbox://styles/mapbox/light-v11',
      })

      map.on('load', () => {
        setStyleLoaded(true)
        onMapReady?.(map)
      })

      mapRef.current = map
    } catch {
      // No Mapbox token in this build: show a placeholder instead of crashing
      setMapUnavailable(true)
    }

    return () => {
      markersRef.current.forEach(m => m.remove())
      markersRef.current = []
      mapRef.current?.remove()
      mapRef.current = null
      setStyleLoaded(false)
    }
  }, [])

  // Add/update markers whenever style is loaded AND projects change
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleLoaded) return

    // Clear existing markers
    markersRef.current.forEach(m => m.remove())
    markersRef.current = []

    const validProjects = projects.filter(
      (p): p is Project & { latitude: number; longitude: number } =>
        p.latitude != null && p.longitude != null
    )
    if (validProjects.length > 0) {
      markersRef.current = addProjectMarkers(map, validProjects, onProjectClick)

      // Fit map to show all markers
      const bounds = new mapbox.LngLatBounds()
      validProjects.forEach(p => {
        bounds.extend([p.longitude, p.latitude])
      })
      map.fitBounds(bounds, { padding: 60, maxZoom: 10, duration: 1000 })
    }
  }, [projects, onProjectClick, styleLoaded])

  // Fly to selected state
  useEffect(() => {
    if (selectedState && mapRef.current?.isStyleLoaded()) {
      flyToState(mapRef.current, selectedState)
    }
  }, [selectedState])

  const handleZoomIn = useCallback(() => {
    mapRef.current?.zoomIn({ duration: 500 })
  }, [])

  const handleZoomOut = useCallback(() => {
    mapRef.current?.zoomOut({ duration: 500 })
  }, [])

  const handleReset = useCallback(() => {
    mapRef.current?.flyTo({
      center: [8.6753, 9.0820],
      zoom: 5.5,
      duration: 1200,
      essential: true,
    })
  }, [])

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} style={{ position: 'absolute', width: '100%', height: '100%' }} />

      {mapUnavailable && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-low text-ink-muted text-sm">
          {hasMapboxToken ? 'Map failed to load' : 'Map unavailable in this build. Set the VITE_MAPBOX_TOKEN environment variable to enable it.'}
        </div>
      )}

      {showControls && !mapUnavailable && (
        <div className="absolute top-4 right-4 flex flex-col gap-1">
          <button
            onClick={handleZoomIn}
            className="w-8 h-8 bg-ivory-surface border border-edge text-ink-deep hover:bg-selection transition-colors flex items-center justify-center text-lg font-mono"
            title="Zoom in"
          >
            +
          </button>
          <button
            onClick={handleZoomOut}
            className="w-8 h-8 bg-ivory-surface border border-edge text-ink-deep hover:bg-selection transition-colors flex items-center justify-center text-lg font-mono"
            title="Zoom out"
          >
            −
          </button>
          <button
            onClick={handleReset}
            className="w-8 h-8 bg-ivory-surface border border-edge text-ink-deep hover:bg-selection transition-colors flex items-center justify-center text-xs font-mono"
            title="Reset view"
          >
            ⌂
          </button>
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-ivory-surface border border-edge px-4 py-3">
        <div className="text-label-caps text-ink-muted mb-2">Status</div>
        <div className="flex gap-3 text-data-sm">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 bg-forest" />
            <span className="text-ink-deep">On track</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 bg-oxblood" />
            <span className="text-ink-deep">Over</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 bg-ink-faint" />
            <span className="text-ink-deep">Unknown</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function flyToState(map: any, state: string) {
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
  }
  const coords = stateCoords[state] || [8.6753, 9.0820]
  map.flyTo({ center: coords, zoom: 8, essential: true, duration: 1200 })
}
