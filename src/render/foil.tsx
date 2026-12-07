/**
 * Foil / spot-UV masks.
 *
 * Every element has a foil role: 'foil' paints foil, 'block' covers whatever foil is
 * beneath it (so text over a foil frame isn't foiled), 'ignore' doesn't affect the mask.
 * Elements are drawn bottom-to-top as flat silhouettes, so the mask matches what you see.
 */
import type { Card, CardElement, FoilRole, Project, RenderMode, Template } from '../model/types';
import { cardClipD, ElementView, viewBoxFor } from './CardSvg';
import { buildContext, findTemplate, isElementVisible, renderElements, type RenderContext } from './resolve';

export type FoilStyle = 'print-black' | 'print-white' | 'alpha';

export function defaultFoilRole(el: CardElement): FoilRole {
  return el.type === 'effect' ? 'ignore' : 'block';
}

export function foilRole(el: CardElement, rarityId: string | null | undefined): FoilRole {
  if (el.foil === 'foil') {
    if (el.foilFor?.length && !(rarityId && el.foilFor.includes(rarityId))) return defaultFoilRole(el);
    return 'foil';
  }
  return el.foil ?? defaultFoilRole(el);
}

export function cardHasFoil(project: Project, card: Card, mode: RenderMode = 'vector'): boolean {
  const f = card.foil ?? 'template';
  if (f === 'none') return false;
  if (f === 'full') return true;
  const t = findTemplate(project, card.templateId);
  if (!t) return false;
  const rc = buildContext(project, t, card, mode);
  return renderElements(t, rc).some((el) => isElementVisible(el, rc) && foilRole(el, card.rarityId) === 'foil');
}

export function templateHasFoil(t: Template): boolean {
  return t.elements.some((el) => el.foil === 'foil');
}

function silhouetteFilter(id: string, color: string, vb: number[], hard: boolean) {
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={vb[0] - 50} y={vb[1] - 50} width={vb[2] + 100} height={vb[3] + 100} colorInterpolationFilters="sRGB">
      <feFlood floodColor={color} result="c" />
      <feComposite in="c" in2="SourceAlpha" operator="in" result="s" />
      {hard && (
        <feComponentTransfer in="s">
          {/* anything more than ~10% opaque counts, so faint holo overlays still register */}
          <feFuncA type="discrete" tableValues="0 1 1 1 1 1 1 1 1 1" />
        </feComponentTransfer>
      )}
    </filter>
  );
}

function MaskContent({ rc: rc0, idp, foilColor, blockColor, hard }: { rc: RenderContext; idp: string; foilColor: string; blockColor: string; hard: boolean }) {
  const rc: RenderContext = { ...rc0, maskMode: true };
  const vb = viewBoxFor(rc.project, rc.mode);
  const f = rc.card?.foil ?? 'template';
  return (
    <>
      <defs>
        {silhouetteFilter(`${idp}-sf`, foilColor, vb, hard)}
        {silhouetteFilter(`${idp}-sb`, blockColor, vb, hard)}
        <clipPath id={`${idp}-clip`}>
          <path d={cardClipD(rc.project, rc.mode)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${idp}-clip)`}>
        {f === 'full' ? (
          <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill={foilColor} />
        ) : f === 'none' ? null : (
          renderElements(rc.template, rc).map((el) => {
            const role = foilRole(el, rc.card?.rarityId);
            if (role === 'ignore') return null;
            return <ElementView key={el.id} el={el} rc={rc} idp={idp} silhouette={`url(#${idp}-${role === 'foil' ? 'sf' : 'sb'})`} />;
          })
        )}
      </g>
    </>
  );
}

export interface FoilMaskSvgProps {
  project: Project;
  template: Template;
  card: Card | null;
  mode: RenderMode;
  style: FoilStyle;
  idPrefix: string;
  width?: number | string;
  height?: number | string;
  fontCss?: string;
}

/**
 * Standalone mask document.
 *  print-black: black = foil on white (what most print shops ask for)
 *  print-white: white = foil on black
 *  alpha:       white foil on transparent, soft edges (for game shaders)
 */
export function FoilMaskSvg({ project, template, card, mode, style, idPrefix: idp, width, height, fontCss }: FoilMaskSvgProps) {
  const rc = buildContext(project, template, card, mode);
  const vb = viewBoxFor(project, mode);
  const full = { x: vb[0], y: vb[1], width: vb[2], height: vb[3] };
  const crisp = mode === 'pixel' ? 'crispEdges' : undefined;
  if (style === 'alpha') {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox={vb.join(' ')} width={width} height={height} shapeRendering={crisp}>
        <defs>
          {fontCss ? <style dangerouslySetInnerHTML={{ __html: fontCss }} /> : null}
          <mask id={`${idp}-m`} maskUnits="userSpaceOnUse" {...full}>
            <rect {...full} fill="#000000" />
            <MaskContent rc={rc} idp={idp} foilColor="#ffffff" blockColor="#000000" hard={mode === 'pixel'} />
          </mask>
        </defs>
        <rect {...full} fill="#ffffff" mask={`url(#${idp}-m)`} />
      </svg>
    );
  }
  const fg = style === 'print-black' ? '#000000' : '#ffffff';
  const bg = style === 'print-black' ? '#ffffff' : '#000000';
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={vb.join(' ')} width={width} height={height} shapeRendering={crisp}>
      <defs>{fontCss ? <style dangerouslySetInnerHTML={{ __html: fontCss }} /> : null}</defs>
      <rect {...full} fill={bg} />
      <MaskContent rc={rc} idp={idp} foilColor={fg} blockColor={bg} hard />
    </svg>
  );
}

const HOLO = ['#ff4fa3', '#ffc04d', '#f3ff6b', '#4dffb0', '#4dd5ff', '#9a6bff', '#ff4fa3'];

/** Animated holographic shimmer over the foil areas, for the editor preview. */
export function FoilShimmer({ project, template, card, mode, className }: { project: Project; template: Template; card: Card | null; mode: RenderMode; className?: string }) {
  const rc = buildContext(project, template, card, mode);
  const vb = viewBoxFor(project, mode);
  const full = { x: vb[0], y: vb[1], width: vb[2], height: vb[3] };
  const idp = 'foilfx';
  const period = Math.max(vb[2], vb[3]) * 0.45;
  return (
    <svg className={className} viewBox={vb.join(' ')} style={{ mixBlendMode: 'hard-light', pointerEvents: 'none' }}>
      <defs>
        <mask id={`${idp}-m`} maskUnits="userSpaceOnUse" {...full}>
          <rect {...full} fill="#000000" />
          <MaskContent rc={rc} idp={idp} foilColor="#ffffff" blockColor="#000000" hard={false} />
        </mask>
        <linearGradient id={`${idp}-g`} gradientUnits="userSpaceOnUse" x1={vb[0]} y1={vb[1]} x2={vb[0] + period} y2={vb[1] + period} spreadMethod="repeat">
          {HOLO.map((c, i) => (
            <stop key={i} offset={i / (HOLO.length - 1)} stopColor={c} />
          ))}
          <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to={`${period} ${period}`} dur="5s" repeatCount="indefinite" />
        </linearGradient>
        <linearGradient id={`${idp}-s`} gradientUnits="userSpaceOnUse" x1={vb[0]} y1={vb[1] + vb[3]} x2={vb[0] + vb[2]} y2={vb[1]}>
          <stop offset={0} stopColor="#ffffff" stopOpacity={0} />
          <stop offset={0.45} stopColor="#ffffff" stopOpacity={0} />
          <stop offset={0.5} stopColor="#ffffff" stopOpacity={0.9} />
          <stop offset={0.55} stopColor="#ffffff" stopOpacity={0} />
          <stop offset={1} stopColor="#ffffff" stopOpacity={0} />
          <animateTransform attributeName="gradientTransform" type="translate" values={`${-vb[2]} ${vb[3]};${vb[2]} ${-vb[3]}`} dur="3.2s" repeatCount="indefinite" />
        </linearGradient>
      </defs>
      <g mask={`url(#${idp}-m)`}>
        <rect {...full} fill={`url(#${idp}-g)`} opacity={0.55} />
        <rect {...full} fill={`url(#${idp}-s)`} />
      </g>
    </svg>
  );
}
