/**
 * The canvas chrome of sections, at screen size over the page: the selected section's frame (a dashed outline over
 * its stretch of the page, a "Section" tab and "Add block" at its bottom), and "+ New section" buttons in the left
 * gutter at every place a section can open. The buttons are quiet until hovered; a hovered one draws a line across
 * the page where the new section goes.
 */
import type { ReactNode } from 'react';
import { PAGE_PADDING } from '../export/types';
import type { Area } from '../model/gaps';
import { newSectionSpots, type NewSectionSpot, type SectionGroup, type SectionSpan } from '../model/sections';
import { Icon } from './icons';

export interface SectionFrameProps {
  span: SectionSpan;
  name: string;
  shared: boolean;
  /** The page's width in page pixels. */
  width: number;
  scale: number;
  onAdd(): void;
}

export function SectionFrame({ span, name, shared, width, scale, onAdd }: SectionFrameProps) {
  const style = { left: 0, top: (span.top + PAGE_PADDING) * scale, width: width * scale, height: span.height * scale };
  return (
    <div className="section-frame" data-testid="section-frame" data-section={span.key} style={style}>
      <span className="section-frame-tab">{shared ? `${name} · every page` : `Section · ${name}`}</span>
      {!shared && (
        <button type="button" className="chrome section-frame-add" data-testid="section-frame-add" onClick={onAdd}>
          <Icon name="plus" size={12} />Add block
        </button>
      )}
    </div>
  );
}

export interface NewSectionButtonsProps {
  spots: readonly NewSectionSpot[];
  spans: readonly SectionSpan[];
  width: number;
  scale: number;
  onOpen(spot: NewSectionSpot): void;
}

/** Where a spot is, in page pixels from the content top: the top of the section it opens above, else the page end. */
function spotY(spot: NewSectionSpot, spans: readonly SectionSpan[]): number | undefined {
  const above = spot.before ?? (spot.at.where === 'before' ? spot.at.id : undefined);
  if (above !== undefined) return spans.find((s) => s.key === above)?.top;
  const last = spans[spans.length - 1];
  return last && last.top + last.height;
}

export function NewSectionButtons({ spots, spans, width, scale, onOpen }: NewSectionButtonsProps) {
  return (
    <>
      {spots.map((spot) => {
        const y = spotY(spot, spans);
        if (y === undefined) return null;
        return (
          <div key={`${spot.at.id}:${spot.at.where}`} className="chrome new-section" data-before={spot.before ?? 'end'} style={{ top: (y + PAGE_PADDING) * scale, width: width * scale }}>
            <button type="button" className="new-section-plus" data-testid="new-section" data-before={spot.before ?? 'end'} aria-label="New section" title="New section here" onClick={() => onOpen(spot)}>
              <Icon name="plus" size={12} />
            </button>
            <span className="new-section-line" aria-hidden="true"><span>New section</span></span>
          </div>
        );
      })}
    </>
  );
}

export interface SectionLayerInput {
  /** The page's width in page pixels (undefined before it is laid out). */
  width: number | undefined;
  scale: number;
  spans: readonly SectionSpan[];
  groups: readonly SectionGroup[];
  selected: string | undefined;
  name: string;
  onAdd(group: SectionGroup): void;
  onOpen(spot: NewSectionSpot): void;
}

/** The section chrome for the canvas, and the selected section's area (page pixels), which gaps keep out of. */
export function sectionLayer(input: SectionLayerInput): { layer: ReactNode; area: Area | undefined } {
  const { width, scale, spans, groups } = input;
  if (width === undefined || groups.length === 0) return { layer: null, area: undefined };
  const span = spans.find((s) => s.key === input.selected);
  const group = groups.find((g) => g.key === input.selected);
  const layer = (
    <>
      {span && group && <SectionFrame span={span} name={input.name} shared={group.shared} width={width} scale={scale} onAdd={() => input.onAdd(group)} />}
      <NewSectionButtons spots={newSectionSpots(groups)} spans={spans} width={width} scale={scale} onOpen={input.onOpen} />
    </>
  );
  return { layer, area: span && { x: 0, y: span.top, width, height: span.height } };
}
