import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { createNeshanTileLayer, type NeshanMapType } from '@/lib/neshan';

/** react-leaflet child that adds the shared base map (Neshan, or satellite). */
export function NeshanBaseLayer({ mapType = 'standard-day' }: { mapType?: NeshanMapType }) {
  const map = useMap();
  useEffect(() => {
    const layer = createNeshanTileLayer(mapType).addTo(map);
    return () => {
      map.removeLayer(layer);
    };
  }, [map, mapType]);
  return null;
}
