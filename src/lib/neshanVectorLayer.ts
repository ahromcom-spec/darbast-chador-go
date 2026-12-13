/**
 * Leaflet layer that draws the Neshan (نشان) vector base map underneath the
 * existing Leaflet markers, popups and controls.
 *
 * The Neshan web SDK (@neshan-maps-platform/maplibre-sdk) is loaded lazily and
 * rendered into a non-interactive div at the back of the Leaflet container;
 * Leaflet keeps handling all input and the MapLibre camera follows it.
 */
import L from 'leaflet';

export const NESHAN_STYLES = {
  light: 'https://static.neshan.org/sdk/maplibre/styles/light.json',
  dark: 'https://static.neshan.org/sdk/maplibre/styles/dark.json',
} as const;

export type NeshanStyleName = keyof typeof NESHAN_STYLES;

let sdkPromise: Promise<any> | null = null;
function loadNeshanSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import('@neshan-maps-platform/maplibre-sdk'),
      import('@neshan-maps-platform/maplibre-sdk/style.css'),
    ]).then(([mod]) => (mod as any).default ?? mod);
  }
  return sdkPromise;
}

export const NeshanVectorLayer = L.Layer.extend({
  initialize(this: any, apiKey: string, style: NeshanStyleName = 'light', options?: L.LayerOptions) {
    L.Util.setOptions(this, options);
    this._apiKey = apiKey;
    this._style = style;
  },

  onAdd(this: any, map: L.Map) {
    const container = map.getContainer();
    const el = L.DomUtil.create('div', 'neshan-base-map');
    el.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none;';
    container.insertBefore(el, container.firstChild);
    this._el = el;
    this._leaflet = map;
    this._sync = () => {
      if (!this._gl) return;
      const c = map.getCenter();
      this._gl.jumpTo({ center: [c.lng, c.lat], zoom: map.getZoom() - 1 });
    };
    this._zoomAnim = (e: any) => {
      if (!this._gl) return;
      this._gl.easeTo({ center: [e.center.lng, e.center.lat], zoom: e.zoom - 1, duration: 250 });
    };
    this._resize = () => this._gl?.resize();
    map.on('move zoom moveend zoomend viewreset', this._sync);
    map.on('zoomanim', this._zoomAnim);
    map.on('resize', this._resize);

    loadNeshanSdk()
      .then((maplibregl) => {
        if (!this._el) return; // removed before the SDK loaded
        const c = map.getCenter();
        this._gl = new maplibregl.Map({
          container: el,
          style: NESHAN_STYLES[this._style as NeshanStyleName],
          center: [c.lng, c.lat],
          zoom: map.getZoom() - 1,
          interactive: false,
          attributionControl: false,
          apiKey: this._apiKey,
        });
        this._gl.on('load', () => this.fire('load'));
        this._gl.on('error', (e: any) => this.fire('tileerror', { error: e?.error }));
      })
      .catch((error) => this.fire('tileerror', { error }));
    return this;
  },

  onRemove(this: any, map: L.Map) {
    map.off('move zoom moveend zoomend viewreset', this._sync);
    map.off('zoomanim', this._zoomAnim);
    map.off('resize', this._resize);
    this._gl?.remove();
    this._gl = null;
    this._el?.remove();
    this._el = null;
    return this;
  },

  getAttribution() {
    return '&copy; <a href="https://neshan.org" target="_blank" rel="noopener">نقشه نشان</a>';
  },

  /** TileLayer-compatible no-ops used by existing callers. */
  redraw(this: any) {
    this._gl?.resize();
    return this;
  },
  setUrl(this: any) {
    return this;
  },
});
