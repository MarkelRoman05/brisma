import { colorCssSeguro, creaSvgBase, crearSvgEl } from './chart-utils';

let sparkGradSeq = 0;

export function renderSparklineChart(
  cont: HTMLElement,
  valores: (number | null)[],
  color: string,
  alto = 28
): void {
  cont.replaceChildren();
  const primerIdx = valores.findIndex((x) => x != null);
  if (primerIdx === -1) return;
  const serie = valores.slice(primerIdx);
  const v = serie.filter((x): x is number => x != null);
  if (v.length < 2) return;

  const W = Math.max(cont.clientWidth, 60);
  const H = alto;
  const padX = 3;
  const padY = 4;
  const mx = Math.max(...v);
  const mn = Math.min(...v);
  const rango = mx - mn || 1;
  const n = serie.length;
  const colorSeguro = colorCssSeguro(color, '#10b981');

  let dd = '';
  let dArea = '';
  let segInicioX: number | null = null;
  let segFinX = 0;
  let lastX = 0;
  let lastY = 0;
  let ab = false;

  const cerrarSegmento = () => {
    if (segInicioX !== null) {
      dArea += `L${segFinX.toFixed(1)} ${(H - 1).toFixed(1)} L${segInicioX.toFixed(1)} ${(H - 1).toFixed(1)} Z `;
      segInicioX = null;
    }
  };

  serie.forEach((x, i) => {
    if (x == null) {
      cerrarSegmento();
      ab = false;
      return;
    }
    const px = n > 1 ? (i / (n - 1)) * (W - padX * 2) + padX : W / 2;
    const py = H - padY - ((x - mn) / rango) * (H - padY * 2);
    const coord = `${px.toFixed(1)} ${py.toFixed(1)} `;
    if (!ab) {
      dd += 'M' + coord;
      dArea += 'M' + coord;
      segInicioX = px;
    } else {
      dd += 'L' + coord;
      dArea += 'L' + coord;
    }
    segFinX = px;
    lastX = px;
    lastY = py;
    ab = true;
  });
  cerrarSegmento();

  const gradId = `cap-spark-g-${++sparkGradSeq}`;
  const svg = creaSvgBase(W, H, 'spark', `Miniatura de tendencia con ${v.length} puntos`);

  const defs = crearSvgEl('defs', {});
  const grad = crearSvgEl('linearGradient', {
    id: gradId,
    x1: '0',
    y1: '0',
    x2: '0',
    y2: '1',
  });
  grad.appendChild(
    crearSvgEl('stop', { offset: '0%', 'stop-color': colorSeguro, 'stop-opacity': '0.16' })
  );
  grad.appendChild(
    crearSvgEl('stop', { offset: '100%', 'stop-color': colorSeguro, 'stop-opacity': '0' })
  );
  defs.appendChild(grad);
  svg.appendChild(defs);

  svg.appendChild(
    crearSvgEl('path', {
      d: dArea,
      fill: `url(#${gradId})`,
      stroke: 'none',
    })
  );
  svg.appendChild(
    crearSvgEl('path', {
      d: dd,
      fill: 'none',
      stroke: colorSeguro,
      'stroke-width': 1.85,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  svg.appendChild(
    crearSvgEl('circle', {
      cx: lastX.toFixed(1),
      cy: lastY.toFixed(1),
      r: '2.4',
      fill: colorSeguro,
    })
  );
  cont.appendChild(svg);
}
