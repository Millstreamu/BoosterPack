import { memo } from 'react';
import type { Card, Project, Template } from '../model/types';
import { CardSvg } from '../render/CardSvg';

interface Props {
  project: Project;
  card: Card | null;
  template: Template;
  width?: number | string;
  className?: string;
}

function Thumb({ project, card, template, width = '100%', className = 'thumb' }: Props) {
  return (
    <CardSvg
      project={project}
      template={template}
      card={card}
      mode="vector"
      idPrefix={`th-${card?.id ?? template.id}`}
      width={width}
      className={className}
    />
  );
}

/** Re-render only when something the thumbnail actually depends on changes. */
export const CardThumb = memo(Thumb, (a, b) => {
  const pa = a.project;
  const pb = b.project;
  return (
    a.card === b.card &&
    a.template === b.template &&
    a.width === b.width &&
    pa.palettes === pb.palettes &&
    pa.rarities === pb.rarities &&
    pa.assets === pb.assets &&
    pa.cardSize === pb.cardSize &&
    pa.paletteSlots === pb.paletteSlots &&
    pa.vector === pb.vector &&
    pa.name === pb.name &&
    pa.cards.length === pb.cards.length
  );
});
