// Paints the views away from the page, so choosing one never holds up typing or scrolling.
import { paintScene } from './scenes.js';
onmessage = ({ data: { n, id, w, h, dpr, glass } }) => { try { const c = new OffscreenCanvas(1, 1); paintScene(c, id, w, h, dpr, glass, true); const b = c.transferToImageBitmap(); postMessage({ n, b }, [b]); } catch (e) { postMessage({ n, bad: String(e) }); } };
